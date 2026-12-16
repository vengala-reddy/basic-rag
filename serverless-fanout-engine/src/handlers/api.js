import { PutObjectCommand } from '@aws-sdk/client-s3';
import { GetCommand } from '@aws-sdk/lib-dynamodb';
import { canCall } from '../lib/access.js';
import { parseBatch } from '../lib/batch.js';
import { ddb, s3 } from '../lib/clients.js';

const BATCH_ID = /^[A-Za-z0-9._-]{1,64}$/;

const json = (statusCode, body) => ({
  statusCode,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

function caller(event) {
  const auth = event.requestContext?.authorizer ?? {};
  return { sub: auth.principalId ?? auth.sub, roles: auth.roles ? String(auth.roles).split(',') : [] };
}

function forbidden(route, event, roles) {
  console.warn(
    JSON.stringify({
      msg: 'access denied',
      route,
      roles,
      authorizerKeys: Object.keys(event.requestContext?.authorizer ?? {}),
      hasAuthorizationHeader: Boolean(event.headers?.Authorization ?? event.headers?.authorization),
    }),
  );
  return json(403, { message: 'Forbidden' });
}

/**
 * POST /batches (TELLER). Writes the batch to incoming/api/ so the S3 -> SQS -> worker pipeline from 8.1 picks it up.
 * IfNoneMatch makes the write create-only, so resubmitting a batchId is a 409 instead of a silent overwrite.
 */
export async function submitBatch(event) {
  const { sub, roles } = caller(event);
  if (!canCall('POST /batches', roles)) return forbidden('POST /batches', event, roles);

  const body = event.isBase64Encoded ? Buffer.from(event.body ?? '', 'base64').toString('utf8') : (event.body ?? '');
  let batch;
  try {
    batch = parseBatch(body, 'POST /batches');
  } catch (err) {
    return json(400, { message: err.message });
  }
  if (!BATCH_ID.test(batch.batchId)) {
    return json(400, { message: 'batchId must be 1-64 letters, digits, dots, underscores or hyphens' });
  }

  const key = `incoming/api/${batch.batchId}.json`;
  try {
    await s3.send(
      new PutObjectCommand({
        Bucket: process.env.INGEST_BUCKET,
        Key: key,
        Body: body,
        ContentType: 'application/json',
        IfNoneMatch: '*',
        Metadata: { 'submitted-by': sub },
      }),
    );
  } catch (err) {
    // 412: the key already exists. 409: a concurrent write to the same key won.
    if ([409, 412].includes(err.$metadata?.httpStatusCode)) {
      return json(409, { message: `Batch ${batch.batchId} was already submitted` });
    }
    throw err;
  }

  console.info(JSON.stringify({ msg: 'batch submitted', batchId: batch.batchId, key, submittedBy: sub }));
  return json(202, { batchId: batch.batchId, key, payments: batch.payments.length });
}

/** GET /payments/{paymentId} (TELLER, AUDITOR, OPS). Reads the record the worker wrote with putOnce. */
export async function getPayment(event) {
  const { roles } = caller(event);
  if (!canCall('GET /payments/{paymentId}', roles)) return forbidden('GET /payments/{paymentId}', event, roles);

  const paymentId = event.pathParameters?.paymentId;
  const { Item } = await ddb.send(
    new GetCommand({ TableName: process.env.IDEMPOTENCY_TABLE, Key: { pk: `PAYMENT#${paymentId}` } }),
  );
  if (!Item) return json(404, { message: `Payment ${paymentId} not found` });

  const { pk, expiresAt, ...payment } = Item;
  return json(200, { paymentId, ...payment });
}
