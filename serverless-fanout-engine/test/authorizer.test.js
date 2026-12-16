import assert from 'node:assert/strict';
import { afterEach, before, beforeEach, describe, it } from 'node:test';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { mockClient } from 'aws-sdk-client-mock';
import { SignJWT, exportJWK, generateKeyPair } from 'jose';
import { submitBatch } from '../src/handlers/api.js';
import { handler } from '../src/handlers/authorizer.js';

const s3Mock = mockClient(S3Client);

const ISSUER = 'http://localhost:8090/payments';
const AUDIENCE = 'fanout-api';
const API_STAGE_ARN = 'arn:aws:execute-api:us-east-1:000000000000:abc123/local';

let jwksUri;
let jwk;
let trustedKey;
let untrustedKey;

const nowSeconds = () => Math.floor(Date.now() / 1000);

function sign({
  roles = ['TELLER'],
  key = trustedKey.privateKey,
  alg = 'RS256',
  kid = 'k1',
  issuer = ISSUER,
  audience = ['banking-core-service', AUDIENCE],
  expiresAt = nowSeconds() + 300,
} = {}) {
  return new SignJWT({ roles })
    .setProtectedHeader({ alg, kid })
    .setSubject('teller-app')
    .setIssuer(issuer)
    .setAudience(audience)
    .setIssuedAt()
    .setExpirationTime(expiresAt)
    .sign(key);
}

const tokenEvent = (authorizationToken, route = 'POST/batches') => ({
  type: 'TOKEN',
  authorizationToken,
  methodArn: `${API_STAGE_ARN}/${route}`,
});

describe('JWT authorizer', () => {
  before(async () => {
    trustedKey = await generateKeyPair('RS256');
    untrustedKey = await generateKeyPair('RS256');
    jwk = { ...(await exportJWK(trustedKey.publicKey)), kid: 'k1', alg: 'RS256', use: 'sig' };
    jwksUri = 'http://oauth2.test/payments/jwks';
  });

  beforeEach((t) => {
    process.env.JWT_ISSUER = ISSUER;
    process.env.JWT_AUDIENCE = AUDIENCE;
    process.env.JWKS_URI = jwksUri;
    t.mock.method(console, 'info', () => {});
    // jose fetches the key set with the global fetch: serve it from memory, and fail like an unreachable IdP otherwise.
    t.mock.method(globalThis, 'fetch', async (url) => {
      if (String(url) !== jwksUri) throw new TypeError('fetch failed');
      return Response.json({ keys: [jwk] });
    });
  });

  it('allows a TELLER every route its role grants, so the cached policy also covers its next call', async () => {
    const result = await handler(tokenEvent(`Bearer ${await sign()}`));

    assert.deepEqual(result, {
      principalId: 'teller-app',
      policyDocument: {
        Version: '2012-10-17',
        Statement: [
          {
            Action: 'execute-api:Invoke',
            Effect: 'Allow',
            Resource: [`${API_STAGE_ARN}/POST/batches`, `${API_STAGE_ARN}/GET/payments/*`],
          },
        ],
      },
      context: { sub: 'teller-app', roles: 'TELLER' },
    });
  });

  it('leaves POST /batches out of an AUDITOR policy, so API Gateway answers 403', async () => {
    const result = await handler(tokenEvent(`Bearer ${await sign({ roles: ['AUDITOR'] })}`));

    assert.deepEqual(result.policyDocument.Statement, [
      { Action: 'execute-api:Invoke', Effect: 'Allow', Resource: [`${API_STAGE_ARN}/GET/payments/*`] },
    ]);
  });

  it('returns an explicit Deny for a valid token whose roles grant no route', async () => {
    const result = await handler(tokenEvent(`Bearer ${await sign({ roles: ['GUEST'] })}`, 'GET/payments/PAY-1'));

    assert.deepEqual(result.policyDocument.Statement, [
      { Action: 'execute-api:Invoke', Effect: 'Deny', Resource: `${API_STAGE_ARN}/GET/payments/PAY-1` },
    ]);
  });

  const rejected = {
    'a token without the Bearer scheme': async () => sign(),
    'an expired token': async () => `Bearer ${await sign({ expiresAt: nowSeconds() - 120 })}`,
    'a token for another audience': async () => `Bearer ${await sign({ audience: ['banking-core-service'] })}`,
    'a token from another issuer': async () => `Bearer ${await sign({ issuer: 'http://evil.example.com/payments' })}`,
    'a token signed by an untrusted key with a trusted kid': async () =>
      `Bearer ${await sign({ key: untrustedKey.privateKey })}`,
    'a token whose kid is not in the JWKS': async () => `Bearer ${await sign({ kid: 'k2' })}`,
    'an HS256 token (algorithm confusion)': async () =>
      `Bearer ${await sign({ alg: 'HS256', key: new TextEncoder().encode('a-guessable-shared-secret-of-32b') })}`,
  };
  for (const [name, authorizationToken] of Object.entries(rejected)) {
    it(`answers 401 (throws "Unauthorized") for ${name}`, async () => {
      await assert.rejects(handler(tokenEvent(await authorizationToken())), { message: 'Unauthorized' });
    });
  }

  it('fails closed with a 500, not a 401, when the JWKS endpoint is unreachable', async () => {
    process.env.JWKS_URI = 'http://127.0.0.1:1/payments/jwks';

    await assert.rejects(handler(tokenEvent(`Bearer ${await sign()}`)), (err) => {
      assert.match(err.message, /^JWKS unavailable/);
      return true;
    });
  });

  it('refuses to run without an audience instead of silently skipping the aud check', async () => {
    delete process.env.JWT_AUDIENCE;

    await assert.rejects(handler(tokenEvent(`Bearer ${await sign()}`)), /Authorizer misconfigured/);
  });

  describe('API handlers on LocalStack, where no authorizer runs', () => {
    const apiEvent = async (options) => ({
      headers: { Authorization: `Bearer ${await sign(options)}` },
      body: JSON.stringify({ batchId: 'B-1', payments: [{ paymentId: 'P-1', amount: '1.00', currency: 'USD' }] }),
      requestContext: {},
    });

    beforeEach(() => {
      process.env.VERIFY_JWT_IN_HANDLER = 'true';
      process.env.INGEST_BUCKET = 'fanout-engine-test-ingest-000000000000';
      s3Mock.reset();
      s3Mock.on(PutObjectCommand).resolves({});
    });

    afterEach(() => {
      delete process.env.VERIFY_JWT_IN_HANDLER;
    });

    it('verifies the bearer token itself and lets a TELLER submit', async (t) => {
      t.mock.method(console, 'warn', () => {});
      const response = await submitBatch(await apiEvent());

      assert.equal(response.statusCode, 202);
      assert.equal(s3Mock.commandCalls(PutObjectCommand)[0].args[0].input.Metadata['submitted-by'], 'teller-app');
    });

    it('answers 403 to an AUDITOR token and 401 to a bad or missing token, without touching S3', async (t) => {
      t.mock.method(console, 'warn', () => {});
      const forged = await apiEvent({ key: untrustedKey.privateKey });
      const missing = { ...(await apiEvent()), headers: {} };

      assert.equal((await submitBatch(await apiEvent({ roles: ['AUDITOR'] }))).statusCode, 403);
      assert.equal((await submitBatch(forged)).statusCode, 401);
      assert.equal((await submitBatch(missing)).statusCode, 401);
      assert.equal(s3Mock.commandCalls(PutObjectCommand).length, 0);
    });

    it('does not verify anything when the stage does not set VERIFY_JWT_IN_HANDLER, as on AWS', async (t) => {
      t.mock.method(console, 'warn', () => {});
      delete process.env.VERIFY_JWT_IN_HANDLER;

      const response = await submitBatch(await apiEvent());

      assert.equal(response.statusCode, 403);
    });
  });
});
