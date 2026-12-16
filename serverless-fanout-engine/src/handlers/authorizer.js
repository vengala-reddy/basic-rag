import { allowedRoutes } from '../lib/access.js';
import { Unauthorized, verifyBearer } from '../lib/jwt.js';

const log = (fields) => console.info(JSON.stringify(fields));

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
  let sub;
  let roles;
  try {
    ({ sub, roles } = await verifyBearer(event.authorizationToken));
  } catch (err) {
    if (!(err instanceof Unauthorized)) throw err;
    log({ msg: 'token rejected', reason: err.message });
    // API Gateway maps exactly this message to a 401 response.
    throw new Error('Unauthorized');
  }

  const routes = allowedRoutes(roles);
  const apiStageArn = event.methodArn.split('/').slice(0, 2).join('/');
  log({ msg: 'token accepted', sub, roles, routes });

  return {
    principalId: sub,
    policyDocument: {
      Version: '2012-10-17',
      Statement: [
        routes.length > 0
          ? { Action: 'execute-api:Invoke', Effect: 'Allow', Resource: routes.map((route) => routeArn(apiStageArn, route)) }
          : { Action: 'execute-api:Invoke', Effect: 'Deny', Resource: event.methodArn },
      ],
    },
    // Context values must be strings, numbers or booleans; handlers read them from requestContext.authorizer.
    context: { sub, roles: roles.join(',') },
  };
}
