import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { MessageRejected, SendEmailCommand, SESClient } from '@aws-sdk/client-ses';
import { DynamoDBDocumentClient, PutCommand } from '@aws-sdk/lib-dynamodb';
import { mockClient } from 'aws-sdk-client-mock';
import { handler } from '../src/handlers/worker.js';

const BUCKET = 'fanout-engine-test-ingest-000000000000';
const BATCH = {
  batchId: 'BATCH-TEST-001',
  payments: [
    { paymentId: 'PAY-1', amount: '125.00', currency: 'USD' },
    { paymentId: 'PAY-2', amount: '980.50', currency: 'EUR' },
    { paymentId: 'PAY-3', amount: '-5.00', currency: 'USD' },
  ],
};
const INVALID_BATCH = { batchId: 'BATCH-TEST-BAD', payments: 'not-an-array' };

const s3Mock = mockClient(S3Client);
const ddbMock = mockClient(DynamoDBDocumentClient);
const sesMock = mockClient(SESClient);

function sqsRecord(messageId, key, receiveCount = 1) {
  return {
    messageId,
    attributes: { ApproximateReceiveCount: String(receiveCount) },
    body: JSON.stringify({
      Records: [{ eventSource: 'aws:s3', eventName: 'ObjectCreated:Put', s3: { bucket: { name: BUCKET }, object: { key } } }],
    }),
  };
}

const objectBody = (json) => ({ Body: { transformToString: async () => JSON.stringify(json) } });

function captureLogs(t) {
  const info = t.mock.method(console, 'info', () => {});
  const error = t.mock.method(console, 'error', () => {});
  const parse = (fn) => fn.mock.calls.map((call) => JSON.parse(call.arguments[0]));
  return { info: () => parse(info), error: () => parse(error) };
}

describe('worker handler', () => {
  beforeEach(() => {
    process.env.IDEMPOTENCY_TABLE = 'fanout-engine-test-idempotency';
    process.env.IDEMPOTENCY_TTL_DAYS = '30';
    process.env.MAX_RECEIVE_COUNT = '3';
    process.env.ALERT_FROM = 'alerts@payments.example.com';
    process.env.ALERT_TO = 'ops@payments.example.com';
    s3Mock.reset();
    ddbMock.reset();
    sesMock.reset();
  });

  it('records each payment once with a conditional put and rejects business-rule failures without retrying', async (t) => {
    const logs = captureLogs(t);
    s3Mock.on(GetObjectCommand).resolves(objectBody(BATCH));
    ddbMock.on(PutCommand).resolves({});

    const result = await handler({ Records: [sqsRecord('m-1', 'incoming/eod+batch%231.json')] });

    assert.deepEqual(result, { batchItemFailures: [] });
    assert.deepEqual(s3Mock.commandCalls(GetObjectCommand)[0].args[0].input, {
      Bucket: BUCKET,
      Key: 'incoming/eod batch#1.json',
    });
    const puts = ddbMock.commandCalls(PutCommand).map((call) => call.args[0].input);
    assert.deepEqual(
      puts.map((put) => [put.Item.pk, put.Item.status]),
      [
        ['PAYMENT#PAY-1', 'ACCEPTED'],
        ['PAYMENT#PAY-2', 'ACCEPTED'],
        ['PAYMENT#PAY-3', 'REJECTED'],
      ],
    );
    assert.ok(puts.every((put) => put.ConditionExpression === 'attribute_not_exists(pk)'));
    const ttlSeconds = puts[0].Item.expiresAt - Math.floor(Date.now() / 1000);
    assert.ok(Math.abs(ttlSeconds - 30 * 86_400) < 60, 'expiresAt is epoch seconds, 30 days ahead');
    assert.deepEqual(logs.info(), [
      {
        msg: 'batch processed',
        batchId: 'BATCH-TEST-001',
        source: `s3://${BUCKET}/incoming/eod batch#1.json`,
        accepted: 2,
        rejected: 1,
        duplicates: 0,
      },
    ]);
  });

  it('counts already-recorded payments as duplicates instead of failing the message', async (t) => {
    const logs = captureLogs(t);
    s3Mock.on(GetObjectCommand).resolves(objectBody(BATCH));
    ddbMock
      .on(PutCommand)
      .rejects(new ConditionalCheckFailedException({ message: 'The conditional request failed', $metadata: {} }));

    const result = await handler({ Records: [sqsRecord('m-2', 'incoming/batch-replay.json')] });

    assert.deepEqual(result, { batchItemFailures: [] });
    assert.deepEqual(logs.info(), [
      {
        msg: 'batch processed',
        batchId: 'BATCH-TEST-001',
        source: `s3://${BUCKET}/incoming/batch-replay.json`,
        accepted: 0,
        rejected: 0,
        duplicates: 3,
      },
    ]);
  });

  it('ignores the s3:TestEvent that S3 sends when the bucket notification is created', async (t) => {
    const logs = captureLogs(t);
    const testEvent = {
      messageId: 'm-test',
      attributes: { ApproximateReceiveCount: '1' },
      body: JSON.stringify({ Service: 'Amazon S3', Event: 's3:TestEvent', Time: '2026-12-15T18:00:00.000Z', Bucket: BUCKET }),
    };

    const result = await handler({ Records: [testEvent] });

    assert.deepEqual(result, { batchItemFailures: [] });
    assert.equal(s3Mock.commandCalls(GetObjectCommand).length, 0);
    assert.deepEqual(logs.info(), [{ msg: 'ignored s3:TestEvent', messageId: 'm-test' }]);
  });

  it('reports only the malformed file in batchItemFailures so the rest of the batch is not retried', async (t) => {
    captureLogs(t);
    s3Mock.on(GetObjectCommand, { Key: 'incoming/good.json' }).resolves(objectBody(BATCH));
    s3Mock.on(GetObjectCommand, { Key: 'incoming/bad.json' }).resolves(objectBody(INVALID_BATCH));
    ddbMock.on(PutCommand).resolves({});

    const result = await handler({
      Records: [sqsRecord('m-good', 'incoming/good.json'), sqsRecord('m-bad', 'incoming/bad.json')],
    });

    assert.deepEqual(result, { batchItemFailures: [{ itemIdentifier: 'm-bad' }] });
    assert.equal(ddbMock.commandCalls(PutCommand).length, 3);
    assert.equal(sesMock.commandCalls(SendEmailCommand).length, 0);
  });

  it('emails ops through SES only on the final attempt before SQS moves the message to the DLQ', async (t) => {
    captureLogs(t);
    s3Mock.on(GetObjectCommand).resolves(objectBody(INVALID_BATCH));
    sesMock.on(SendEmailCommand).resolves({ MessageId: 'ses-1' });

    await handler({ Records: [sqsRecord('m-bad', 'incoming/bad.json', 2)] });
    assert.equal(sesMock.commandCalls(SendEmailCommand).length, 0);

    const result = await handler({ Records: [sqsRecord('m-bad', 'incoming/bad.json', 3)] });

    assert.deepEqual(result, { batchItemFailures: [{ itemIdentifier: 'm-bad' }] });
    const emails = sesMock.commandCalls(SendEmailCommand).map((call) => call.args[0].input);
    assert.equal(emails.length, 1);
    assert.equal(emails[0].Source, 'alerts@payments.example.com');
    assert.deepEqual(emails[0].Destination, { ToAddresses: ['ops@payments.example.com'] });
    assert.equal(
      emails[0].Message.Subject.Data,
      '[fanout-engine] SQS message m-bad failed 3 times and is moving to the DLQ',
    );
  });

  it('still returns the partial batch response when the SES alert itself fails', async (t) => {
    const logs = captureLogs(t);
    s3Mock.on(GetObjectCommand).resolves(objectBody(INVALID_BATCH));
    sesMock
      .on(SendEmailCommand)
      .rejects(new MessageRejected({ message: 'Email address is not verified.', $metadata: {} }));

    const result = await handler({ Records: [sqsRecord('m-bad', 'incoming/bad.json', 3)] });

    assert.deepEqual(result, { batchItemFailures: [{ itemIdentifier: 'm-bad' }] });
    assert.deepEqual(
      logs.error().map((entry) => entry.msg),
      ['message failed', 'SES alert failed'],
    );
  });
});
