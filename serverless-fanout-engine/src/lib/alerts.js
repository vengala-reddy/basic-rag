import { SendEmailCommand } from '@aws-sdk/client-ses';
import { ses } from './clients.js';

export async function sendDeadLetterAlert({ messageId, receiveCount, error }) {
  await ses.send(
    new SendEmailCommand({
      Source: process.env.ALERT_FROM,
      Destination: { ToAddresses: [process.env.ALERT_TO] },
      Message: {
        Subject: {
          Data: `[fanout-engine] SQS message ${messageId} failed ${receiveCount} times and is moving to the DLQ`,
        },
        Body: {
          Text: {
            Data: `Message ${messageId} failed on attempt ${receiveCount} and will be moved to the dead-letter queue.\n\nError: ${error.message}\n`,
          },
        },
      },
    }),
  );
}

export async function sendEodDlqAlert({ businessDate, timeZone, dlqDepth, dlqUrl }) {
  await ses.send(
    new SendEmailCommand({
      Source: process.env.ALERT_FROM,
      Destination: { ToAddresses: [process.env.ALERT_TO] },
      Message: {
        Subject: {
          Data: `[fanout-engine] EOD cut-off ${businessDate} (${timeZone}): ${dlqDepth} message(s) in the payment DLQ`,
        },
        Body: {
          Text: {
            Data:
              `At the ${businessDate} end-of-day cut-off, ${dlqDepth} payment batch message(s) were waiting in the dead-letter queue:\n${dlqUrl}\n\n` +
              'Fix the cause, then redrive them to the ingest queue with aws sqs start-message-move-task --source-arn <DLQ ARN>.\n',
          },
        },
      },
    }),
  );
}
