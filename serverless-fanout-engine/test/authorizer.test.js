import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, before, beforeEach, describe, it } from 'node:test';
import { SignJWT, exportJWK, generateKeyPair } from 'jose';
import { handler } from '../src/handlers/authorizer.js';

const ISSUER = 'http://localhost:8090/payments';
const AUDIENCE = 'fanout-api';
const API_STAGE_ARN = 'arn:aws:execute-api:us-east-1:000000000000:abc123/local';

let server;
let jwksUri;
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
    const jwk = { ...(await exportJWK(trustedKey.publicKey)), kid: 'k1', alg: 'RS256', use: 'sig' };
    server = createServer((req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ keys: [jwk] }));
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    jwksUri = `http://127.0.0.1:${server.address().port}/payments/jwks`;
  });

  after(() => {
    server.closeAllConnections();
    server.close();
  });

  beforeEach((t) => {
    process.env.JWT_ISSUER = ISSUER;
    process.env.JWT_AUDIENCE = AUDIENCE;
    process.env.JWKS_URI = jwksUri;
    t.mock.method(console, 'info', () => {});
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
});
