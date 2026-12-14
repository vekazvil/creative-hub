import type { EmailMessage } from '@creative-hub/connectors';
import { APP_NAME } from '@creative-hub/core';

export function codeEmail(
  to: string,
  code: string,
  minutes: number,
  purpose: 'status' | 'send' | 'access',
): EmailMessage {
  const what =
    purpose === 'send'
      ? 'to confirm your email and send your request'
      : purpose === 'access'
        ? 'to open the request pages (your access key)'
        : 'to see the status of your requests';
  return {
    to,
    subject: `Your ${APP_NAME} ${purpose === 'access' ? 'access key' : 'code'}: ${code}`,
    text: `Your code ${what} is ${code}.\n\nIt works once, for ${minutes} minutes. If you didn't ask for it, you can ignore this email.`,
    html: `<!doctype html><html><body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1d1d1f;background:#f5f5f7;padding:40px 16px"><div style="max-width:480px;margin:0 auto;background:#fff;border-radius:18px;padding:40px"><div style="font-size:15px;font-weight:600;color:#6e6e73;padding-bottom:24px">${APP_NAME}</div><div style="font-size:15px;color:#424245">Your code ${what}:</div><div style="font-size:34px;font-weight:600;letter-spacing:0.2em;padding:16px 0">${code}</div><div style="font-size:13px;color:#86868b">It works once, for ${minutes} minutes. If you didn't ask for it, you can ignore this email.</div></div></body></html>`,
  };
}
