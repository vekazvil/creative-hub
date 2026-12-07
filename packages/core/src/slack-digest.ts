import { z } from 'zod';

/*
 * The daily read of each project's Slack channel: a running summary of what was said there, so
 * the assistants know the conversation (what was decided, what changed, what is still open and
 * who waits on whom) without anybody retelling it. Read only, from the channels the bot opened.
 */

/** One message a person wrote, as kept for the digest. */
export interface DigestMessage {
  ts: string;
  author: string;
  text: string;
}

export const slackDigestSchema = z.object({
  summary: z
    .string()
    .describe(
      'The conversation so far in at most 120 words: what was agreed or decided, what changed in the request, where the work stands. Plain sentences, names of people as written.',
    ),
  open: z
    .array(z.string())
    .describe(
      'What is still open, one short line each, naming who it waits on when the messages say so: "Ana to confirm the copy", "Waiting on the vendor template from Pedro". Empty when nothing is open.',
    ),
});
export type SlackDigest = z.infer<typeof slackDigestSchema>;

export function slackDigestInstructions(project: string): string {
  return [
    `You keep the running summary of the Slack channel of one creative project: ${project}.`,
    'You get the summary so far (may be empty) and the new messages since then, oldest first. Return the updated summary and the list of what is still open.',
    'Keep what still holds from the summary so far, drop what the new messages settled, add what is new. A point that was open and got answered leaves the open list.',
    'State only what the messages say. Never guess a decision, a date or who is responsible. Greetings, thanks and small talk are left out.',
    'Write in English, also when the messages are in Spanish. Keep names, project numbers, dates and file names as written.',
  ].join('\n');
}

/** The new messages as the model reads them: "[Dec 7, 14:05] Florence: text". */
export function digestTranscript(messages: readonly DigestMessage[]): string {
  return messages
    .map((m) => {
      const when = new Date(Number(m.ts.split('.')[0]) * 1000);
      const stamp = Number.isNaN(when.getTime())
        ? ''
        : `[${when.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/Chicago' })}] `;
      return `${stamp}${m.author}: ${m.text}`;
    })
    .join('\n');
}

/** The digest as lines for an assistant's context; empty when there is none. */
export function slackDigestLines(d: {
  summary: string | null;
  open: readonly string[] | null;
}): string[] {
  if (!d.summary) return [];
  return [
    `Slack conversation so far: ${d.summary}`,
    ...(d.open?.length ? [`Still open on Slack: ${d.open.join('; ')}`] : []),
  ];
}
