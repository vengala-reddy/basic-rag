import { createRemoteJWKSet, jwtVerify } from 'jose';

const BEARER = /^Bearer ([\w-]+\.[\w-]+\.[\w-]+)$/;
// The token's fault, so a 401. Any other key-set failure (IdP down, timeout, bad JWKS) is ours: fail closed with a 500.
const TOKEN_KEY_ERRORS = new Set(['ERR_JWKS_NO_MATCHING_KEY', 'ERR_JWKS_MULTIPLE_MATCHING_KEYS']);

/** The caller's token is missing, malformed or not valid for this API. */
export class Unauthorized extends Error {}
/** The IdP's signing keys could not be fetched. */
export class KeySetUnavailable extends Error {}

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

/**
 * Verifies an `Authorization: Bearer <jwt>` value (RS256, issuer, audience, expiry) and returns the caller's identity.
 * Throws Unauthorized for a bad token and KeySetUnavailable when the IdP's keys cannot be fetched.
 */
export async function verifyBearer(authorization) {
  const { issuer, audience } = config();
  const token = BEARER.exec(authorization ?? '')?.[1];
  if (!token) throw new Unauthorized('missing or malformed bearer token');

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
    throw new Unauthorized(err.code ?? err.message);
  }

  const roles = Array.isArray(payload.roles) ? payload.roles.filter((role) => typeof role === 'string') : [];
  return { sub: payload.sub, roles };
}
