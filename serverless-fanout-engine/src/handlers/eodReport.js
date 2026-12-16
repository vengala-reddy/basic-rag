import { GetQueueAttributesCommand } from '@aws-sdk/client-sqs';
import { sendEodDlqAlert } from '../lib/alerts.js';
import { sqs } from '../lib/clients.js';
import { putOnce, release } from '../lib/idempotency.js';

const logInfo = (fields) => console.info(JSON.stringify(fields));
const logError = (fields) => console.error(JSON.stringify(fields));

// EventBridge Scheduler replaces <aws.scheduler.*> placeholders in the schedule input; a manual invoke leaves them out.
const schedulerValue = (value) => (typeof value === 'string' && !value.startsWith('<aws.scheduler.') ? value : undefined);

// The business date is the calendar date in the cut-off's time zone; from 19:00 EST / 20:00 EDT the UTC date is already tomorrow.
function businessDate(instant, timeZone) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(instant)
    .reduce((acc, { type, value }) => ({ ...acc, [type]: value }), {});
  return `${parts.year}-${parts.month}-${parts.day}`;
}

/**
 * EventBridge Scheduler entry point (asynchronous invoke): at the end-of-day cut-off, emails ops once per business date
 * if payment batches are still waiting in the DLQ.
 */
export async function handler(event = {}) {
  const timeZone = process.env.BUSINESS_TIMEZONE;
  const dlqUrl = process.env.DLQ_URL;
  // The scheduled time, not the clock, so Scheduler duplicates and Lambda retries hours later map to the same business date.
  const scheduledMs = Date.parse(schedulerValue(event.scheduledTime));
  const scheduledAt = Number.isNaN(scheduledMs) ? new Date() : new Date(scheduledMs);
  const date = businessDate(scheduledAt, timeZone);

  const { Attributes } = await sqs.send(
    new GetQueueAttributesCommand({ QueueUrl: dlqUrl, AttributeNames: ['ApproximateNumberOfMessages'] }),
  );
  const dlqDepth = Number(Attributes?.ApproximateNumberOfMessages ?? 0);
  const summary = {
    businessDate: date,
    timeZone,
    scheduledTime: scheduledAt.toISOString(),
    executionId: schedulerValue(event.executionId),
    dlqDepth,
  };

  if (dlqDepth === 0) {
    logInfo({ msg: 'eod cut-off clear', ...summary });
    return { status: 'CLEAR', ...summary };
  }

  const pk = `EOD_REPORT#${date}`;
  const firstTime = await putOnce({ pk, dlqDepth, scheduledTime: summary.scheduledTime, recordedAt: new Date().toISOString() });
  if (!firstTime) {
    logInfo({ msg: 'eod report already sent', ...summary });
    return { status: 'DUPLICATE', ...summary };
  }

  try {
    await sendEodDlqAlert({ businessDate: date, timeZone, dlqDepth, dlqUrl });
  } catch (error) {
    // Free the business date so Lambda's async retry can send the report, then fail this attempt.
    await release(pk).catch((releaseError) =>
      logError({ msg: 'eod report claim not released', pk, error: releaseError.message }),
    );
    logError({ msg: 'eod report failed', ...summary, error: error.message });
    throw error;
  }

  logInfo({ msg: 'eod report sent', ...summary });
  return { status: 'ALERTED', ...summary };
}
