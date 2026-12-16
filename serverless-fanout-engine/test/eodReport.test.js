import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import { MessageRejected, SendEmailCommand, SESClient } from '@aws-sdk/client-ses';
import { GetQueueAttributesCommand, SQSClient } from '@aws-sdk/client-sqs';
import { DeleteCommand, DynamoDBDocumentClient, PutCommand } from '@aws-sdk/lib-dynamodb';
import { mockClient } from 'aws-sdk-client-mock';
import { handler } from '../src/handlers/eodReport.js';

const DLQ_URL = 'http://sqs.us-east-1.localhost.localstack.cloud:4566/000000000000/fanout-engine-test-ingest-dlq';
// Wednesday 2026-12-16 17:30 in New York (EST, UTC-5).
const SCHEDULED = { scheduledTime: '2026-12-16T22:30:00Z', executionId: 'exec-1' };

const sqsMock = mockClient(SQSClient);
const ddbMock = mockClient(DynamoDBDocumentClient);
const sesMock = mockClient(SESClient);

const dlqDepth = (count) =>
  sqsMock.on(GetQueueAttributesCommand).resolves({ Attributes: { ApproximateNumberOfMessages: String(count) } });

function captureLogs(t) {
  const info = t.mock.method(console, 'info', () => {});
  const error = t.mock.method(console, 'error', () => {});
  const parse = (fn) => fn.mock.calls.map((call) => JSON.parse(call.arguments[0]));
  return { info: () => parse(info), error: () => parse(error) };
}

describe('eodReport handler', () => {
  beforeEach(() => {
    process.env.BUSINESS_TIMEZONE = 'America/New_York';
    process.env.DLQ_URL = DLQ_URL;
    process.env.IDEMPOTENCY_TABLE = 'fanout-engine-test-idempotency';
    process.env.IDEMPOTENCY_TTL_DAYS = '30';
    process.env.ALERT_FROM = 'alerts@payments.example.com';
    process.env.ALERT_TO = 'ops@payments.example.com';
    sqsMock.reset();
    ddbMock.reset();
    sesMock.reset();
  });

  it('logs a clear cut-off and sends nothing when the DLQ is empty', async (t) => {
    const logs = captureLogs(t);
    dlqDepth(0);

    const result = await handler(SCHEDULED);

    assert.equal(result.status, 'CLEAR');
    assert.deepEqual(sqsMock.commandCalls(GetQueueAttributesCommand)[0].args[0].input, {
      QueueUrl: DLQ_URL,
      AttributeNames: ['ApproximateNumberOfMessages'],
    });
    assert.equal(ddbMock.commandCalls(PutCommand).length, 0);
    assert.equal(sesMock.commandCalls(SendEmailCommand).length, 0);
    assert.deepEqual(logs.info(), [
      {
        msg: 'eod cut-off clear',
        businessDate: '2026-12-16',
        timeZone: 'America/New_York',
        scheduledTime: '2026-12-16T22:30:00.000Z',
        executionId: 'exec-1',
        dlqDepth: 0,
      },
    ]);
  });

  it('claims the business date of the scheduled time, not of the clock, before emailing ops', async (t) => {
    captureLogs(t);
    // A retry running after midnight in New York still reports the day the schedule fired for.
    t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-17T06:00:00Z') });
    dlqDepth(2);
    ddbMock.on(PutCommand).resolves({});
    sesMock.on(SendEmailCommand).resolves({ MessageId: 'ses-1' });

    const result = await handler(SCHEDULED);

    assert.equal(result.status, 'ALERTED');
    const put = ddbMock.commandCalls(PutCommand)[0].args[0].input;
    assert.equal(put.Item.pk, 'EOD_REPORT#2026-12-16');
    assert.equal(put.ConditionExpression, 'attribute_not_exists(pk)');
    const emails = sesMock.commandCalls(SendEmailCommand).map((call) => call.args[0].input);
    assert.equal(emails.length, 1);
    assert.deepEqual(emails[0].Destination, { ToAddresses: ['ops@payments.example.com'] });
    assert.equal(
      emails[0].Message.Subject.Data,
      '[fanout-engine] EOD cut-off 2026-12-16 (America/New_York): 2 message(s) in the payment DLQ',
    );
    assert.match(emails[0].Message.Body.Text.Data, new RegExp(DLQ_URL));
  });

  it('skips the email when a duplicate delivery finds the business date already claimed', async (t) => {
    const logs = captureLogs(t);
    dlqDepth(2);
    ddbMock
      .on(PutCommand)
      .rejects(new ConditionalCheckFailedException({ message: 'The conditional request failed', $metadata: {} }));

    const result = await handler({ ...SCHEDULED, executionId: 'exec-2' });

    assert.equal(result.status, 'DUPLICATE');
    assert.equal(sesMock.commandCalls(SendEmailCommand).length, 0);
    assert.deepEqual(
      logs.info().map((entry) => [entry.msg, entry.executionId]),
      [['eod report already sent', 'exec-2']],
    );
  });

  it('releases the claim and fails the invocation when SES rejects the email, so a retry can resend it', async (t) => {
    const logs = captureLogs(t);
    dlqDepth(1);
    ddbMock.on(PutCommand).resolves({});
    ddbMock.on(DeleteCommand).resolves({});
    sesMock.on(SendEmailCommand).rejects(new MessageRejected({ message: 'Email address is not verified.', $metadata: {} }));

    await assert.rejects(handler(SCHEDULED), { name: 'MessageRejected' });

    assert.deepEqual(ddbMock.commandCalls(DeleteCommand)[0].args[0].input, {
      TableName: 'fanout-engine-test-idempotency',
      Key: { pk: 'EOD_REPORT#2026-12-16' },
    });
    assert.deepEqual(
      logs.error().map((entry) => entry.msg),
      ['eod report failed'],
    );
  });

  it('uses the New York date of the clock when invoked without Scheduler context', async (t) => {
    captureLogs(t);
    // 22:00 EST on 2026-12-16 is already 2026-12-17 in UTC.
    t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-17T03:00:00Z') });
    dlqDepth(0);

    const result = await handler({ scheduledTime: '<aws.scheduler.scheduled-time>', executionId: '<aws.scheduler.execution-id>' });

    assert.equal(result.businessDate, '2026-12-16');
    assert.equal(result.scheduledTime, '2026-12-17T03:00:00.000Z');
    assert.equal(result.executionId, undefined);
  });
});
