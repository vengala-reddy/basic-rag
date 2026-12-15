import { createRemoteJWKSet, jwtVerify } from 'jose';
import { allowedRoutes } from '../lib/access.js';

const BEARER = /^Bearer ([\w-]+\.[\w-]+\.[\w-]+)$/;
// The token's fault, so a 401. Any other key-set failure (IdP down, timeout, bad JWKS) is ours: fail closed with a 500.
const TOKEN_KEY_ERRORS = new Set(['ERR_JWKS_NO_MATCHING_KEY', 'ERR_JWKS_MULTIPLE_MATCHING_KEYS']);

class KeySetUnavailable extends Error {}

const log = (fields) => console.info(JSON.stringify(fields));

// Cached per execution environment: jose refetches the key set only for an unknown `kid` (key rotation).
let jwks;
let jwksUri;

async function signingKey(protectedHeader, token) {
  try {
    return await jwks(protectedHeader, token);
  } catch (err) {
    if (TOKEN_KEY_ERRORS.has(err.code)) throw err;
    throw new KeySetUnavailable(`JWKS unavailable: ${err.message}`, { cause: err });
  }
}

function config() {
  const { JWT_ISSUER, JWT_AUDIENCE, JWKS_URI } = process.env;
  if (!JWT_ISSUER || !JWT_AUDIENCE || !JWKS_URI) {
    throw new Error('Authorizer misconfigured: JWT_ISSUER, JWT_AUDIENCE and JWKS_URI are required');
  }
  if (JWKS_URI !== jwksUri) {
    jwks = createRemoteJWKSet(new URL(JWKS_URI), { timeoutDuration: 3000 });
    jwksUri = JWKS_URI;
  }
  return { issuer: JWT_ISSUER, audience: JWT_AUDIENCE };
}

/** API Gateway maps exactly this message to a 401 response. */
function unauthorized(reason) {
  log({ msg: 'token rejected', reason });
  throw new Error('Unauthorized');
}

// 'GET /payments/{paymentId}' -> 'arn:aws:execute-api:<region>:<account>:<apiId>/<stage>/GET/payments/*'
function routeArn(apiStageArn, route) {
  const [method, path] = route.split(' ');
  return `${apiStageArn}/${method}${path.replace(/\{[^}]+\}/g, '*')}`;
}

/**
 * REST API TOKEN authorizer. Verifies an RS256 bearer JWT and returns a policy covering every route the caller's
 * roles allow, not just the requested one, because API Gateway caches the policy per token for resultTtlInSeconds.
 */
export async function handler(event) {
  const { issuer, audience } = config();
  const token = BEARER.exec(event.authorizationToken ?? '')?.[1];
  if (!token) unauthorized('missing or malformed bearer token');

  let payload;
  try {
    ({ payload } = await jwtVerify(token, signingKey, {
      issuer,
      audience,
      algorithms: ['RS256'],
      requiredClaims: ['sub', 'exp'],
      clockTolerance: 30,
    }));
  } catch (err) {
    if (err instanceof KeySetUnavailable) throw err;
    unauthorized(err.code ?? err.message);
  }

  const roles = Array.isArray(payload.roles) ? payload.roles.filter((role) => typeof role === 'string') : [];
  const routes = allowedRoutes(roles);
  const apiStageArn = event.methodArn.split('/').slice(0, 2).join('/');
  log({ msg: 'token accepted', sub: payload.sub, roles, routes });

  return {
    principalId: payload.sub,
    policyDocument: {
      Version: '2012-10-17',
      Statement: [
        routes.length > 0
          ? { Action: 'execute-api:Invoke', Effect: 'Allow', Resource: routes.map((route) => routeArn(apiStageArn, route)) }
          : { Action: 'execute-api:Invoke', Effect: 'Deny', Resource: event.methodArn },
      ],
    },
    // Context values must be strings, numbers or booleans; handlers read them from requestContext.authorizer.
    context: { sub: payload.sub, roles: roles.join(',') },
  };
}
