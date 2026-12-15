import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { PutObjectCommand, S3Client, S3ServiceException } from '@aws-sdk/client-s3';
import { DynamoDBDocumentClient, GetCommand } from '@aws-sdk/lib-dynamodb';
import { mockClient } from 'aws-sdk-client-mock';
import { getPayment, submitBatch } from '../src/handlers/api.js';

const BUCKET = 'fanout-engine-test-ingest-000000000000';
const BATCH = {
  batchId: 'BATCH-API-001',
  payments: [
    { paymentId: 'PAY-2001', amount: '42.00', currency: 'USD' },
    { paymentId: 'PAY-2002', amount: '7.50', currency: 'GBP' },
  ],
};

const s3Mock = mockClient(S3Client);
const ddbMock = mockClient(DynamoDBDocumentClient);

// The Lambda proxy event fields these handlers read; requestContext.authorizer is the authorizer's context.
const apiEvent = ({ roles, body, paymentId }) => ({
  body: body === undefined ? null : body,
  isBase64Encoded: false,
  pathParameters: paymentId ? { paymentId } : null,
  requestContext: { authorizer: { principalId: 'teller-app', sub: 'teller-app', roles } },
});

const parse = (response) => ({ ...response, body: JSON.parse(response.body) });

describe('REST API handlers', () => {
  beforeEach((t) => {
    process.env.INGEST_BUCKET = BUCKET;
    process.env.IDEMPOTENCY_TABLE = 'fanout-engine-test-idempotency';
    s3Mock.reset();
    ddbMock.reset();
    t.mock.method(console, 'info', () => {});
  });

  it('POST /batches stores a TELLER batch create-only under incoming/api/ and answers 202', async () => {
    s3Mock.on(PutObjectCommand).resolves({});
    const body = JSON.stringify(BATCH);

    const response = parse(await submitBatch(apiEvent({ roles: 'TELLER', body })));

    assert.equal(response.statusCode, 202);
    assert.deepEqual(response.body, { batchId: 'BATCH-API-001', key: 'incoming/api/BATCH-API-001.json', payments: 2 });
    assert.deepEqual(s3Mock.commandCalls(PutObjectCommand)[0].args[0].input, {
      Bucket: BUCKET,
      Key: 'incoming/api/BATCH-API-001.json',
      Body: body,
      ContentType: 'application/json',
      IfNoneMatch: '*',
      Metadata: { 'submitted-by': 'teller-app' },
    });
  });

  it('POST /batches answers 409 when S3 reports the batchId was already written', async () => {
    s3Mock.on(PutObjectCommand).rejects(
      new S3ServiceException({
        name: 'PreconditionFailed',
        $fault: 'client',
        $metadata: { httpStatusCode: 412 },
        message: 'At least one of the pre-conditions you specified did not hold',
      }),
    );

    const response = parse(await submitBatch(apiEvent({ roles: 'TELLER', body: JSON.stringify(BATCH) })));

    assert.deepEqual(response.body, { message: 'Batch BATCH-API-001 was already submitted' });
    assert.equal(response.statusCode, 409);
  });

  const badBodies = {
    'malformed JSON': '{"batchId":',
    'a batch without payments[].paymentId': JSON.stringify({ batchId: 'B-1', payments: [{ amount: '1.00' }] }),
    'a batchId that would escape the S3 prefix': JSON.stringify({ ...BATCH, batchId: '../outgoing/B-1' }),
  };
  for (const [name, body] of Object.entries(badBodies)) {
    it(`POST /batches answers 400 without touching S3 for ${name}`, async () => {
      const response = await submitBatch(apiEvent({ roles: 'TELLER', body }));

      assert.equal(response.statusCode, 400);
      assert.equal(s3Mock.commandCalls(PutObjectCommand).length, 0);
    });
  }

  it('POST /batches answers 403 to an AUDITOR even if the gateway policy let the call through', async () => {
    const response = parse(await submitBatch(apiEvent({ roles: 'AUDITOR', body: JSON.stringify(BATCH) })));

    assert.deepEqual(response, {
      statusCode: 403,
      headers: { 'Content-Type': 'application/json' },
      body: { message: 'Forbidden' },
    });
    assert.equal(s3Mock.commandCalls(PutObjectCommand).length, 0);
  });

  it('GET /payments/{paymentId} returns the worker record without its key and TTL attributes', async () => {
    ddbMock.on(GetCommand).resolves({
      Item: {
        pk: 'PAYMENT#PAY-2001',
        status: 'ACCEPTED',
        batchId: 'BATCH-API-001',
        amount: '42.00',
        currency: 'USD',
        expiresAt: 1_900_000_000,
      },
    });

    const response = parse(await getPayment(apiEvent({ roles: 'AUDITOR', paymentId: 'PAY-2001' })));

    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.body, {
      paymentId: 'PAY-2001',
      status: 'ACCEPTED',
      batchId: 'BATCH-API-001',
      amount: '42.00',
      currency: 'USD',
    });
    assert.deepEqual(ddbMock.commandCalls(GetCommand)[0].args[0].input, {
      TableName: 'fanout-engine-test-idempotency',
      Key: { pk: 'PAYMENT#PAY-2001' },
    });
  });

  it('GET /payments/{paymentId} answers 404 for a payment the worker has not recorded', async () => {
    ddbMock.on(GetCommand).resolves({});

    const response = parse(await getPayment(apiEvent({ roles: 'OPS', paymentId: 'PAY-9999' })));

    assert.equal(response.statusCode, 404);
    assert.deepEqual(response.body, { message: 'Payment PAY-9999 not found' });
  });
});
