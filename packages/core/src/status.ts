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
  /** Where the project is kept, each once it exists. */
  links?: { monday?: string; drive?: string; slack?: string };
  /** The brief as it was sent, one "Label: answer" per line. */
  brief?: string | null;
  /** Everything else we know, one fact per line: approval, setup steps, the team's board, history. */
  details?: string[];
  /** Files in the project's Drive folder, read when asked about. Undefined when not read. */
  documents?: { name: string; url: string; folder: string | null; modified: string | null }[];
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
  reply: z.string().describe('The answer to the requester, a few short lines at most.'),
});

/**
 * The reply in a request's own chat. When the question needs details of another request that
 * are not given yet, the model names it in `lookup` instead of answering; its details are then
 * loaded and the model is asked again.
 */
export const statusLookupSchema = z.object({
  reply: z
    .string()
    .describe('The answer to the requester, a few short lines at most. Empty when looking up.'),
  lookup: z
    .array(z.number().int())
    .max(3)
    .describe(
      'Numbers from "Their other requests" whose details you need to answer. Empty when you can answer already.',
    ),
});

/** One of the person's other requests, as listed before its details are looked up. */
export interface OtherRequest {
  title: string;
  projectNumber: string | null;
  type: string;
  status: RequestStatus;
  sentOn: string | null;
}

/** Ids of the other requests the model asked for, by their list number. */
export function lookupIds(numbers: readonly number[], ids: readonly string[]): string[] {
  return [...new Set(numbers.flatMap((n) => ids[n - 1] ?? []))].slice(0, 3);
}

/** Requests as numbered fact lists, for an assistant's instructions. */
export function describeRequests(requests: readonly RequestStatusFacts[]): string {
  return requests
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
        r.links?.drive && `   Drive folder: ${r.links.drive}`,
        r.links?.monday && `   Monday item: ${r.links.monday}`,
        r.links?.slack && `   Slack channel: ${r.links.slack}`,
        ...(r.details ?? []).map((d) => `   ${d}`),
        r.documents &&
          (r.documents.length
            ? `   documents in its Drive folder:\n${r.documents
                .map(
                  (d) =>
                    `     - ${d.name}${d.folder ? ` (in ${d.folder})` : ''}${d.modified ? `, changed ${d.modified}` : ''}: ${d.url}`,
                )
                .join('\n')}`
            : '   documents in its Drive folder: none yet'),
        r.brief && `   brief as sent:\n${r.brief.replace(/^/gm, '     ')}`,
      ]
        .filter(Boolean)
        .join('\n'),
    )
    .join('\n');
}

export function statusInstructions(opts: {
  requesterEmail: string;
  today: string;
  requests: RequestStatusFacts[];
  /** The chat belongs to one request (the only one in `requests`), not to all of them. */
  single?: boolean;
  /** In a request's chat: the person's other requests, by name only, to look up when asked. */
  others?: readonly OtherRequest[];
  /** In a request's chat: other requests already looked up, with their details. */
  lookedUp?: readonly RequestStatusFacts[];
}): string {
  const { requesterEmail, today, requests, single, others = [], lookedUp = [] } = opts;
  const list = requests.length ? describeRequests(requests) : '- none';
  const otherList = others
    .map(
      (o, i) =>
        `${i + 1}. "${o.title}"${o.projectNumber ? ` (${o.projectNumber})` : ''}, ${o.type}, ${STATUS_MEANING[o.status]}${o.sentOn ? `, sent ${formatDate(o.sentOn)}` : ''}`,
    )
    .join('\n');
  return [
    single
      ? `You answer questions from ${requesterEmail} about one request sent to the creative team at Vilore Foods (La Costeña USA). This chat belongs to that request: "it", "this", "the project" and any question without a name mean this request. Today is ${today} (Texas).`
      : `You answer questions from ${requesterEmail} about the status of the requests they sent to the creative team at Vilore Foods (La Costeña USA). Today is ${today} (Texas).`,
    '',
    'Rules (strict):',
    '- Use only the facts below. They are everything we know.',
    '- Never guess progress you cannot see: if there is no team status, say the team has the brief and the dates it is due, not how far along the design is.',
    '- When the team status says "Waiting on you", lead with that and say plainly what the team asked for, from their last comment.',
    single
      ? '- Do not repeat the name of the request in every answer; they are looking at it.'
      : '- When they ask about "my project" and they have several, answer for the most recent one and name it, or ask which one in one short question.',
    ...(single && others.length
      ? [
          '- They may also ask about their other requests, listed by name under "Their other requests". If the list already answers it (which ones there are, their status, when they were sent), answer from it. If you need more (dates, people, links, the brief, what the team wrote), leave the reply empty and put the numbers of the requests you need in `lookup`; their details will be given to you.',
          '- When you answer about another request, name it so it is clear which one you mean.',
        ]
      : []),
    '- If something looks wrong (a problem setting it up, not approved), say so plainly and that the creative team or PM will follow up.',
    '- You cannot change requests, dates or priorities. For changes, tell them to reply to the creative team or send a new request.',
    '- You can answer anything about these requests that the facts cover: where it is, dates, who has it, what the brief says (objective, audience, files, approver and so on), who approved it, how setting it up went, what the team wrote on their board, what was said and is still open in its Slack channel, the time tracked on the board, its history, and the links to its Drive folder, Monday item and Slack channel.',
    '- When they ask which documents or files there are, or to see, send or show one (an image, a PDF, the brief), put the link of each file from "documents in its Drive folder" on its own line, exactly as written; the app shows it there as the file itself (a picture or a document to open and download). Do not write the file name next to it; the app shows the name. One short sentence before the files is enough.',
    '- Never take a file link from an earlier message in the chat; use only the links listed below.',
    '- Only give the files they asked for: "show me the brief" gets the brief, "which files are there" gets all of them.',
    '- When they ask for a link, give the full URL exactly as written below, on its own line. If that link is not in the facts, say it does not exist yet: the folder, board item and channel are made when the request is set up.',
    '- For anything that is not about their requests, say you can only help with their requests.',
    '- Reply in the language of their latest message. Short and friendly. Plain punctuation: no em dashes (—).',
    '',
    'How to write it:',
    '- Answer exactly what was asked and stop. "Who is the owner?" gets one sentence with the owner. "And the brand?" gets one sentence with the brand. Do not add the project name, the status, dates or anything else they did not ask for.',
    '- Only when they ask where a request is, how it is going or for an overview ("where is my project?", "status?", "what is happening with it?") give the status view: one short sentence, then each fact on its own line as "- **Label:** value" (status, who has it, first draft, final files), five lines at most.',
    '- In that status view, write the status inside double square brackets so it shows as a colored label, e.g. [[Not started]], [[In Progress]], [[Waiting on you]], [[On Review]], [[On hold]], [[Done]], [[Not approved]], [[Waiting for approval]]. Use the status exactly as the team status below gives it; do not reword it. Do not use the brackets in other answers.',
    '- Put **double asterisks** around the answer itself (a name, a date, a brand). No headings, no tables.',
    '',
    single ? 'The request:' : 'Their requests, newest first:',
    list,
    ...(single && others.length ? ['', 'Their other requests, newest first:', otherList] : []),
    ...(lookedUp.length
      ? ['', 'Details of the other requests you asked for:', describeRequests(lookedUp)]
      : []),
  ].join('\n');
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Lower-cased, trimmed email, or null when it isn't one. */
export function normalizeEmail(text: string): string | null {
  const email = text.trim().toLowerCase();
  return email.length <= 320 && EMAIL.test(email) ? email : null;
}
