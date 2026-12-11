import { z } from 'zod';

/*
 * "Who is waiting on what", read from the creative team's Monday board. The team keeps working
 * on Monday as before; we only read the item made for a request and turn it into one line on
 * the requester's card: waiting on you, with whom, and what was last asked.
 *
 * Read on the real Master Board (Nov 23): the group and "Responsible" are reliable, subitem
 * statuses are not (almost all sit on the default "On Review"), so they are not used.
 */

export const TEAM_PHASES = [
  'planning',
  'production',
  'waiting_on_you',
  'review',
  'on_hold',
  'delivered',
  'cancelled',
] as const;
export type TeamPhase = (typeof TEAM_PHASES)[number];

/** What we read from one Monday item. */
export interface MondayItemSnapshot {
  groupTitle: string;
  statusLabel: string | null;
  /** The colour of the status label on the board, e.g. "#fdab3d". */
  statusColor?: string | null;
  /** People in "🙋 Responsible". */
  responsible: string[];
  finalDeadline: string | null;
  draftDue: string | null;
  /** Seconds logged in the board's time tracker, and whether a timer is running now. */
  timeTracked?: { seconds: number; running: boolean } | null;
  /** Newest first. Author null for automations. */
  updates: { id: string; at: string; author: string | null; text: string }[];
}

export interface TeamComment {
  id: string;
  author: string;
  at: string;
  text: string;
}

export interface TeamStatus {
  phase: TeamPhase;
  people: string[];
  statusLabel: string | null;
  statusColor?: string | null;
  finalDeadline: string | null;
  draftDue: string | null;
  /** Seconds logged in the board's time tracker, and whether a timer is running now. */
  timeTracked?: { seconds: number; running: boolean } | null;
  /** The newest comment a person wrote, not a brief, meeting notes or an automation. */
  lastComment: TeamComment | null;
}

/** Statuses that mean the team needs something from the requester. */
const WAITING_STATUSES = ['for feedback', 'requester review', 'missing info', 'needs changes'];
/** Updates that aren't a person talking: Ana's brief copy, meeting summaries. */
const NOT_A_COMMENT = [/^short details\s*:/i, /^creative hub brief/i];
const NOT_A_PERSON = ['project meeting sync'];

const has = (text: string | null, words: string[]) =>
  !!text && words.some((w) => text.toLowerCase().includes(w));

export function teamPhase(groupTitle: string, statusLabel: string | null): TeamPhase {
  const g = groupTitle.toLowerCase();
  const s = (statusLabel ?? '').toLowerCase();
  if (s === 'done' || g.includes('delivered')) return 'delivered';
  if (s.includes('canceled') || s.includes('cancelled') || s.includes('rejected'))
    return 'cancelled';
  if (s === 'on hold' || g.includes('on hold')) return 'on_hold';
  // Confirmed by the client (Dec 2026): this group and these statuses wait on the requester.
  if ((g.includes('revision') && g.includes('requester')) || has(statusLabel, WAITING_STATUSES))
    return 'waiting_on_you';
  if (s === 'on review') return 'review';
  if (g.includes('brief') || g.includes('planning') || s === 'planning' || s === 'not started')
    return 'planning';
  return 'production';
}

export function lastHumanComment(updates: MondayItemSnapshot['updates']): TeamComment | null {
  for (const u of updates) {
    const text = u.text.trim();
    if (!u.author || NOT_A_PERSON.includes(u.author.toLowerCase())) continue;
    if (!text || NOT_A_COMMENT.some((re) => re.test(text))) continue;
    return { id: u.id, author: u.author, at: u.at, text: text.slice(0, 4000) };
  }
  return null;
}

export function readTeamStatus(item: MondayItemSnapshot): TeamStatus {
  return {
    phase: teamPhase(item.groupTitle, item.statusLabel),
    people: item.responsible,
    statusLabel: item.statusLabel,
    statusColor: item.statusColor ?? null,
    finalDeadline: item.finalDeadline,
    draftDue: item.draftDue,
    timeTracked: item.timeTracked ?? null,
    lastComment: lastHumanComment(item.updates),
  };
}

const PHASE_TEXT: Record<TeamPhase, string> = {
  planning: 'Being planned',
  production: 'In production',
  waiting_on_you: 'Waiting on you',
  review: 'In review',
  on_hold: 'On hold',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

/** Logged time in words: 5400 → "1h 30m", 600 → "10m", 0 → "0m". */
export function formatTracked(seconds: number): string {
  const minutes = Math.round(Math.max(0, seconds) / 60);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? (m ? `${h}h ${m}m` : `${h}h`) : `${m}m`;
}

/** First names: "Florence Delitzsch, Paula Vanesa Espinosa" → "Florence and Paula". */
export function firstNames(people: string[]): string {
  const names = people.map((p) => p.split(' ')[0]!).filter(Boolean);
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

/**
 * One line for the card, with the status as the team has it on their board: "Not started · with
 * Florence and Paula". Our own word for the phase is used only when the board has no status,
 * and "Waiting on you" always leads when the team needs something from the requester.
 */
export function teamStatusLine(
  s: Pick<TeamStatus, 'phase' | 'people'> & { statusLabel?: string | null },
): string {
  const label = s.statusLabel?.trim();
  const status =
    s.phase === 'waiting_on_you'
      ? `${PHASE_TEXT.waiting_on_you}${label ? ` · ${label}` : ''}`
      : label || PHASE_TEXT[s.phase];
  const who = firstNames(s.people);
  if (s.phase === 'waiting_on_you' || s.phase === 'delivered' || s.phase === 'cancelled' || !who)
    return status;
  return `${status} · with ${who}`;
}

/** The same, in words for the status assistant. */
export function teamStatusForAssistant(s: TeamStatus & { commentSummary?: string | null }): string {
  const parts = [teamStatusLine(s)];
  if (s.timeTracked)
    parts.push(
      s.timeTracked.seconds || s.timeTracked.running
        ? `time tracked on the board so far: ${formatTracked(s.timeTracked.seconds)}${s.timeTracked.running ? ' (a timer is running now)' : ''}`
        : 'no time tracked on the board yet',
    );
  if (s.lastComment)
    parts.push(
      `last comment from ${s.lastComment.author} on ${s.lastComment.at.slice(0, 10)}: ${
        s.commentSummary ?? s.lastComment.text.slice(0, 300)
      }`,
    );
  return parts.join('; ');
}

/** One sentence for the card, from the team's last comment. */
export const commentSummarySchema = z.object({
  summary: z
    .string()
    .describe('One short sentence in English: what the comment asks or says, and of whom.'),
});

export function commentSummaryInstructions(
  author: string,
  /** Where it was written; the summary reads the same either way. */
  where: 'board' | 'slack' = 'board',
): string {
  const place = where === 'slack' ? "in a project's Slack channel" : 'on a project board';
  return [
    `Summarize a comment that ${author} from the creative team wrote ${place}, in one short sentence of at most 20 words, in English (also when the comment is in Spanish).`,
    `- Always start with the author's first name: "${author.split(' ')[0]} …". The author is who wrote it, never the person they mention.`,
    '- If it asks someone for something (a file, a confirmation, feedback, an update), say who is asked, by first name from the @mention, and what: "Ana asks Alfredo for an update on these tasks."',
    '- Never write "you". If nobody is mentioned, say what is asked without naming anyone.',
    '- Otherwise say what it reports: "Florence shared the second round of designs."',
    '- Only what the comment says. No details it does not contain. No @ signs, no links.',
    '- Plain punctuation: no em dashes (—).',
  ].join('\n');
}

/** "01.08 – ", "00-.40 – ", "01-.248 – ": the project number the app puts first. */
const NUMBER_PREFIX = /^\s*\d{1,3}-?\.\d{1,4}\s*[–—-]\s*/;
/** "LC – ", "MULTI – ": the brand's short name after it. */
const BRAND_PREFIX = /^[A-Z][A-Z0-9]{0,7}\s*[–—-]\s*/;

const plain = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();

/**
 * The name the team gave the item on Monday, when it is not the request's own title: the
 * item is named "number – brand – title" when it is made, so a different last part means it
 * was renamed there. Null when it is the same, or empty.
 */
export function renamedOnBoard(itemName: string | null | undefined, title: string | null) {
  if (!itemName?.trim()) return null;
  let name = itemName.trim();
  if (NUMBER_PREFIX.test(name)) name = name.replace(NUMBER_PREFIX, '').replace(BRAND_PREFIX, '');
  name = name.trim();
  if (!name || plain(name) === plain(title ?? '')) return null;
  return name;
}
