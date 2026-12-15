/**
 * Token roles allowed to call each REST route, keyed by `${httpMethod} ${resource}` as API Gateway reports them.
 * The authorizer turns this into the IAM policy, and each handler checks it again (defense in depth).
 */
export const ROUTE_ROLES = Object.freeze({
  'POST /batches': ['TELLER'],
  'GET /payments/{paymentId}': ['TELLER', 'AUDITOR', 'OPS'],
});

export const canCall = (route, roles) => (ROUTE_ROLES[route] ?? []).some((role) => roles.includes(role));

export const allowedRoutes = (roles) => Object.keys(ROUTE_ROLES).filter((route) => canCall(route, roles));
