const AMOUNT = /^\d{1,15}(\.\d{1,2})?$/;
const CURRENCY = /^[A-Z]{3}$/;

/** Structural problems throw, so SQS retries the message and finally moves it to the DLQ. */
export function parseBatch(text, source) {
  let batch;
  try {
    batch = JSON.parse(text);
  } catch (err) {
    throw new Error(`Invalid batch file ${source}: ${err.message}`, { cause: err });
  }
  const valid =
    typeof batch?.batchId === 'string' &&
    Array.isArray(batch.payments) &&
    batch.payments.every((p) => typeof p?.paymentId === 'string' && p.paymentId.length > 0);
  if (!valid) {
    throw new Error(`Invalid batch file ${source}: batchId and payments[].paymentId are required`);
  }
  return batch;
}

/** Business-rule failures are recorded as REJECTED instead of being retried. Amounts are strings: no floats for money. */
export function rejectionReason(payment) {
  if (typeof payment.amount !== 'string' || !AMOUNT.test(payment.amount) || Number(payment.amount) === 0) {
    return 'amount must be a positive decimal string with at most 2 decimals';
  }
  if (typeof payment.currency !== 'string' || !CURRENCY.test(payment.currency)) {
    return 'currency must be a 3-letter ISO 4217 code';
  }
  return undefined;
}
