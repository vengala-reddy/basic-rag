import { DeleteCommand, PutCommand } from '@aws-sdk/lib-dynamodb';
import { ddb } from './clients.js';

const SECONDS_PER_DAY = 86_400;

/**
 * Writes the item only if its key was never written before.
 * Returns false for a repeat (SQS redelivery, duplicate S3 event or replayed file) so the caller skips it.
 */
export async function putOnce(item) {
  const ttlDays = Number(process.env.IDEMPOTENCY_TTL_DAYS ?? 30);
  try {
    await ddb.send(
      new PutCommand({
        TableName: process.env.IDEMPOTENCY_TABLE,
        Item: { ...item, expiresAt: Math.floor(Date.now() / 1000) + ttlDays * SECONDS_PER_DAY },
        ConditionExpression: 'attribute_not_exists(pk)',
      }),
    );
    return true;
  } catch (err) {
    if (err.name === 'ConditionalCheckFailedException') return false;
    throw err;
  }
}

/** Gives up a key claimed with putOnce, so a retry of work that failed after the claim can claim it again. */
export async function release(pk) {
  await ddb.send(new DeleteCommand({ TableName: process.env.IDEMPOTENCY_TABLE, Key: { pk } }));
}
