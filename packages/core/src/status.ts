import { z } from 'zod';

import type { RequestStatus } from './enums';
import { formatDate } from './forms/brief';

/*
 * The status assistant for requesters: someone who sent a request (often through a public link,
 * without an account) asks "where is my project?". It answers only from what Creative Hub knows
 * about that person's own requests. It never guesses progress it can't see.
 */

/** What we know about one of the requester's requests, gathered by the server. */
export interface RequestStatusFacts {
  title: string;
  type: string;
  status: RequestStatus;
  sentOn: string | null;
  projectNumber: string | null;
  firstDraftOn: string | null;
  finalFilesOn: string | null;
  /** The creative team has it on their Monday board. */
  onMonday: boolean;
  /** Latest status from the team's board, once Monday is read (phase 3). */
  teamStatus?: string | null;
}

/** Plain-words meaning of our own statuses, for the assistant. */
export const STATUS_MEANING: Record<RequestStatus, string> = {
  draft: 'not sent yet, still a draft',
  submitted: 'sent; the creative team has the brief',
  pending_approval:
    'sent, but the deadline is under 5 working days, so the PM or creative manager must approve it before work starts',
  approved: 'approved, being set up for the team',
  rejected: 'not approved by the PM or creative manager',
  creating: 'being set up for the team (project number, board, folder)',
  created: 'set up; the creative team is working on it',
  failed: 'sent, but setting it up hit a problem; the team has been told',
  cancelled: 'withdrawn',
};

export const statusReplySchema = z.object({
  reply: z.string().describe('The answer to the requester, a few short sentences at most.'),
});

export function statusInstructions(opts: {
  requesterEmail: string;
  today: string;
  requests: RequestStatusFacts[];
}): string {
  const { requesterEmail, today, requests } = opts;
  const list = requests.length
    ? requests
        .map((r, i) =>
          [
            `${i + 1}. "${r.title}" (${r.type})`,
            `   status: ${STATUS_MEANING[r.status]}`,
            r.sentOn && `   sent: ${formatDate(r.sentOn)}`,
            r.projectNumber && `   project number: ${r.projectNumber}`,
            r.firstDraftOn && `   first draft due: ${formatDate(r.firstDraftOn)}`,
            r.finalFilesOn && `   final files due: ${formatDate(r.finalFilesOn)}`,
            `   on the creative team's board: ${r.onMonday ? 'yes' : 'not yet'}`,
            r.teamStatus && `   team status: ${r.teamStatus}`,
          ]
            .filter(Boolean)
            .join('\n'),
        )
        .join('\n')
    : '- none';
  return [
    `You answer questions from ${requesterEmail} about the status of the requests they sent to the creative team at Vilore Foods (La Costeña USA). Today is ${today} (Texas).`,
    '',
    'Rules (strict):',
    '- Use only the facts below. They are everything we know.',
    '- Never guess progress you cannot see: if there is no team status, say the team has the brief and the dates it is due, not how far along the design is.',
    '- When the team status says "Waiting on you", lead with that and say plainly what the team asked for, from their last comment.',
    '- When they ask about "my project" and they have several, answer for the most recent one and name it, or ask which one in one short question.',
    '- If something looks wrong (a problem setting it up, not approved), say so plainly and that the creative team or PM will follow up.',
    '- You cannot change requests, dates or priorities. For changes, tell them to reply to the creative team or send a new request.',
    '- Only talk about these requests. For anything else, say you can only help with the status of their requests.',
    '- Reply in the language of their latest message. Short and friendly. Plain punctuation: no em dashes (—).',
    '',
    'Their requests, newest first:',
    list,
  ].join('\n');
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Lower-cased, trimmed email, or null when it isn't one. */
export function normalizeEmail(text: string): string | null {
  const email = text.trim().toLowerCase();
  return email.length <= 320 && EMAIL.test(email) ? email : null;
}
