import { GetObjectCommand } from '@aws-sdk/client-s3';
import { sendDeadLetterAlert } from '../lib/alerts.js';
import { parseBatch, rejectionReason } from '../lib/batch.js';
import { s3 } from '../lib/clients.js';
import { putOnce } from '../lib/idempotency.js';

const logInfo = (fields) => console.info(JSON.stringify(fields));
const logError = (fields) => console.error(JSON.stringify(fields));

// S3 event notifications URL-encode object keys and encode spaces as '+'.
const decodeKey = (key) => decodeURIComponent(key.replace(/\+/g, ' '));

/** SQS entry point: returns a partial batch response so only the failed messages are retried. */
export async function handler(event) {
  const results = await Promise.allSettled(event.Records.map(processMessage));
  const batchItemFailures = [];
  for (const [index, result] of results.entries()) {
    if (result.status === 'rejected') {
      const record = event.Records[index];
      batchItemFailures.push({ itemIdentifier: record.messageId });
      await handleFailure(record, result.reason);
    }
  }
  return { batchItemFailures };
}

async function processMessage(record) {
  const body = JSON.parse(record.body);
  if (body.Event === 's3:TestEvent') {
    logInfo({ msg: 'ignored s3:TestEvent', messageId: record.messageId });
    return;
  }
  for (const s3Record of body.Records ?? []) {
    await processBatchFile(s3Record.s3.bucket.name, decodeKey(s3Record.s3.object.key));
  }
}

async function processBatchFile(bucket, key) {
  const source = `s3://${bucket}/${key}`;
  const object = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
  const batch = parseBatch(await object.Body.transformToString(), source);
  const summary = { accepted: 0, rejected: 0, duplicates: 0 };

  for (const payment of batch.payments) {
    const reason = rejectionReason(payment);
    const firstTime = await putOnce({
      pk: `PAYMENT#${payment.paymentId}`,
      status: reason ? 'REJECTED' : 'ACCEPTED',
      reason,
      batchId: batch.batchId,
      amount: payment.amount,
      currency: payment.currency,
      debtorAccount: payment.debtorAccount,
      creditorAccount: payment.creditorAccount,
      source,
      recordedAt: new Date().toISOString(),
    });
    if (!firstTime) summary.duplicates += 1;
    else if (reason) summary.rejected += 1;
    else summary.accepted += 1;
  }

  logInfo({ msg: 'batch processed', batchId: batch.batchId, source, ...summary });
}

async function handleFailure(record, error) {
  const receiveCount = Number(record.attributes?.ApproximateReceiveCount);
  const finalAttempt = receiveCount >= Number(process.env.MAX_RECEIVE_COUNT ?? 3);
  logError({ msg: 'message failed', messageId: record.messageId, receiveCount, finalAttempt, error: error.message });
  if (!finalAttempt) return;
  try {
    await sendDeadLetterAlert({ messageId: record.messageId, receiveCount, error });
  } catch (alertError) {
    logError({ msg: 'SES alert failed', messageId: record.messageId, error: alertError.message });
  }
}
