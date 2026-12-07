import 'server-only';

import { ConsoleEmailSender, ResendEmailSender, type EmailSender } from '@creative-hub/connectors';

let sender: EmailSender | undefined;

/**
 * Email sender for the web app: real email once `RESEND_API_KEY` and `EMAIL_FROM` are set,
 * otherwise messages are printed to the server console (local work; on production that means
 * nobody receives them).
 */
export function getEmailSender(): EmailSender {
  if (sender) return sender;
  const { RESEND_API_KEY, EMAIL_FROM } = process.env;
  if (RESEND_API_KEY && EMAIL_FROM) {
    sender = new ResendEmailSender({ apiKey: RESEND_API_KEY, from: EMAIL_FROM });
  } else {
    if (process.env.NODE_ENV === 'production')
      console.warn('[email] no email provider configured: emails only reach the server log');
    sender = new ConsoleEmailSender();
  }
  return sender;
}
