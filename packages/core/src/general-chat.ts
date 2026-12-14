import { z } from 'zod';

import { blockersOf, stepDone, type WorkTask } from './my-work';

/*
 * The general chat ("Ask about projects"): questions about the work as a whole, not one
 * project. An admin asks about any project, request or person; anyone else about the projects
 * in their own list and their own requests. Only rules and words here; the server decides what
 * the person may see and reads the board, Slack, Drive and the database.
 *
 * Everything that can be worked out is worked out here, not by the model: which projects are
 * overdue and by how many days, the totals, and how much each person has. The model reads the
 * marks and the numbers; it is told never to compare dates or count on its own.
 */

/** Open projects are `P1`, `P2`…; requests in Creative Hub `R1`…; delivered projects `D1`… */
export const GENERAL_REF = /^[PRD]\d{1,4}$/;

/** How many projects or requests one answer may read in full. */
export const GENERAL_LOOKUP_MAX = 3;

export const generalReplySchema = z.object({
  reply: z
    .string()
    .describe(
      'The answer, in the language of the question. Empty only when you ask for more with `lookup` or `delivered`.',
    ),
  lookup: z
    .array(z.string())
    .describe(
      'Refs (e.g. "P12", "R4", "D7") of at most 3 projects or requests you must read in full to answer: the brief, files in Drive, Slack channel and every step. Empty when what you have already answers it.',
    ),
  delivered: z
    .boolean()
    .describe(
      'true when you need delivered (finished) projects to answer and they are not given yet. Otherwise false.',
    ),
  deliveredWords: z
    .array(z.string())
    .describe(
      'With `delivered`: one to three distinctive words the wanted projects have in their name, brand or type, e.g. ["Jumex", "shipper"] or ["newsletter"]. Empty for every delivered project in the period.',
    ),
  deliveredFrom: z
    .string()
    .nullable()
    .describe(
      'With `delivered`: first day of the period asked about (YYYY-MM-DD), by final deadline. null for no start.',
    ),
  deliveredTo: z
    .string()
    .nullable()
    .describe(
      'With `delivered`: last day of the period asked about (YYYY-MM-DD). null for no end.',
    ),
});

export type GeneralReply = z.infer<typeof generalReplySchema>;

/** The refs the model asked for, known ones only, at most `GENERAL_LOOKUP_MAX`. */
export function generalLookups(asked: readonly string[], known: ReadonlySet<string>): string[] {
  const refs = asked.map((r) => r.trim().toUpperCase()).filter((r) => GENERAL_REF.test(r));
  return [...new Set(refs)].filter((r) => known.has(r)).slice(0, GENERAL_LOOKUP_MAX);
}

/** Refs are for the model to ask with; one that slips into an answer is taken out. */
export function stripRefs(reply: string): string {
  return reply
    .replace(/\s*\[[PRD]\d{1,4}\]/g, '')
    .replace(/(^|[\s(])[PRD]\d{1,4}[,:]?\s+(?=\*\*|["“])/gm, '$1')
    .replace(/(\*\*)[PRD]\d{1,4}[,:]?\s+/g, '$1');
}

const DAY_MS = 86_400_000;
/** Whole days from `from` to `to` (ISO dates); negative when `to` is earlier. */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);
}

const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;
const onHold = (t: WorkTask) => /on hold/i.test(t.status) || /on hold/i.test(t.group);

/** Where a project's deadline stands today. Final deadline first, else the first draft. */
export function dueState(
  t: WorkTask,
  today: string,
): { kind: 'overdue' | 'today' | 'ahead' | 'none'; days: number; of: 'final' | 'draft' | null } {
  const date = t.finalDeadline ?? t.draftDue;
  if (!date) return { kind: 'none', days: 0, of: null };
  const of = t.finalDeadline ? 'final' : 'draft';
  const left = daysBetween(today, date);
  if (left < 0) return { kind: 'overdue', days: -left, of };
  return { kind: left === 0 ? 'today' : 'ahead', days: left, of };
}

/** A date with what it means today: "2026-06-26, OVERDUE by 171 days". */
function dated(date: string | null, today: string, hold = false): string {
  if (!date) return 'not set';
  const left = daysBetween(today, date);
  // Paused work is not late: the date is given as it is.
  if (hold) return left < 0 ? `${date} (passed while on hold)` : date;
  if (left < 0) return `${date}, OVERDUE by ${days(-left)}`;
  if (left === 0) return `${date}, due TODAY`;
  return `${date}, in ${days(left)}`;
}

const short = (text: string, max: number) => {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat;
};

/** Monday's own reminder ("The due date is today…") says nothing about the work. */
const AUTOMATION = /the due date is today|please stay attentive to the deliverables/i;

/** What Creative Hub's copy of the board knows beyond the task itself. */
export interface ProjectExtra {
  brand?: string | null;
  category?: string | null;
  driveUrl?: string | null;
  /** What was said in the project's Slack channel (the daily read). */
  slack?: readonly string[];
}

/**
 * One open project as a line for the model, with its ref. Dates carry their meaning today
 * (overdue, in N days), people are named in every role, steps are counted.
 */
export function projectLine(
  ref: string,
  t: WorkTask,
  today: string,
  nameOf: (id: string) => string,
  extra: ProjectExtra = {},
): string {
  const names = (ids: readonly string[]) =>
    [...new Set(ids.map(nameOf))].filter((n) => n !== 'someone').join(', ');
  const open = t.steps.filter((s) => !stepDone(s.status));
  const blockers = blockersOf(t, null);
  const stepPeople = names(open.flatMap((s) => s.owners));
  const update = t.lastUpdate && !AUTOMATION.test(t.lastUpdate.text) ? t.lastUpdate : null;
  const hold = onHold(t);
  return [
    `- [${ref}] "${t.name}"`,
    `group: ${t.group || 'none'}`,
    `status: ${t.status || 'none'}${hold ? ' (ON HOLD, not counted as late)' : ''}`,
    t.priority && `priority: ${t.priority}`,
    extra.brand && `brand: ${extra.brand}`,
    extra.category && `type: ${extra.category}`,
    `final deadline: ${dated(t.finalDeadline, today, hold)}`,
    `first draft: ${dated(t.draftDue, today, hold)}`,
    `responsible: ${names(t.responsible) || 'nobody'}`,
    `owner: ${names(t.owners) || 'nobody'}`,
    t.approvers.length > 0 && `approver: ${names(t.approvers)}`,
    t.steps.length > 0 &&
      `steps: ${t.steps.length - open.length} of ${t.steps.length} done${stepPeople ? `; open steps with: ${stepPeople}` : ''}`,
    blockers.length > 0 &&
      `blocked: ${blockers
        .slice(0, 3)
        .map((b) => `${short(b.what, 160)}${b.who.length ? ` (${names(b.who)})` : ''}`)
        .join(', ')}${blockers.length > 3 ? ` and ${blockers.length - 3} more` : ''}`,
    update &&
      `last update on the board (${update.at.slice(0, 10)}, ${update.author ?? 'unknown'}): ${short(update.text, 240)}`,
    ...(extra.slack ?? []),
    t.url && `Monday link: ${t.url}`,
    extra.driveUrl && `Drive folder: ${extra.driveUrl}`,
  ]
    .filter(Boolean)
    .join(' | ');
}

/** Where an open project stands today, as the heading it is listed under. */
export type ProjectBucket = 'late' | 'today' | 'week' | 'later' | 'undated' | 'hold';

const BUCKETS: readonly ProjectBucket[] = ['late', 'today', 'week', 'later', 'undated', 'hold'];

export const BUCKET_TITLE: Record<ProjectBucket, string> = {
  late: 'LATE: deadline passed, not on hold',
  today: 'DUE TODAY: not late yet',
  week: 'DUE IN THE NEXT 7 DAYS, after today',
  later: 'LATER: due in more than 7 days, not late',
  undated: 'NO DATE: active, without a deadline, not late',
  hold: 'ON HOLD: paused, not late',
};

export function bucketOf(t: WorkTask, today: string): ProjectBucket {
  if (onHold(t)) return 'hold';
  const s = dueState(t, today);
  if (s.kind === 'overdue') return 'late';
  if (s.kind === 'today') return 'today';
  if (s.kind === 'none') return 'undated';
  return s.days <= 7 ? 'week' : 'later';
}

/**
 * Open projects in the order the model reads them: late first (the longest overdue on top),
 * then due today, this week, later, without a date, and on hold last.
 */
export function sortForChat(tasks: readonly WorkTask[], today: string): WorkTask[] {
  const key = (t: WorkTask) =>
    `${BUCKETS.indexOf(bucketOf(t, today))}${t.finalDeadline ?? t.draftDue ?? '9999'}`;
  return [...tasks].sort((a, b) => key(a).localeCompare(key(b)) || a.name.localeCompare(b.name));
}

/**
 * The project lines under a heading per bucket with its count, so "what is late" is one block
 * to read and not a list to pick from. `lines[i]` belongs to `tasks[i]`, in `sortForChat` order.
 */
export function projectSections(
  tasks: readonly WorkTask[],
  lines: readonly string[],
  today: string,
): string[] {
  return BUCKETS.flatMap((bucket) => {
    const mine = lines.filter((_, i) => bucketOf(tasks[i]!, today) === bucket);
    return mine.length ? ['', `${BUCKET_TITLE[bucket]} (${mine.length}):`, ...mine] : [];
  });
}

/** What one person has on the board, as the projects themselves. */
interface Load {
  /** Active projects they are responsible for; `late` are the overdue ones among them. */
  responsible: WorkTask[];
  late: WorkTask[];
  /** Projects on hold they are responsible for. */
  hold: WorkTask[];
  owner: WorkTask[];
  approver: WorkTask[];
  /** Active projects the board says wait on them. */
  blocking: WorkTask[];
  /** Open steps with their name on them, on active projects. */
  steps: number;
}

/**
 * Per person (Monday user id), the projects themselves, so "what does X have", "what of X is
 * late" and "what is X blocking" are read off, not searched for.
 */
export function peopleLoad(tasks: readonly WorkTask[], today: string): Map<string, Load> {
  const load = new Map<string, Load>();
  const of = (id: string) => {
    if (!load.has(id))
      load.set(id, {
        responsible: [],
        late: [],
        hold: [],
        owner: [],
        approver: [],
        blocking: [],
        steps: 0,
      });
    return load.get(id)!;
  };
  for (const t of tasks) {
    const hold = onHold(t);
    for (const id of new Set(t.responsible)) {
      if (hold) of(id).hold.push(t);
      else {
        of(id).responsible.push(t);
        if (dueState(t, today).kind === 'overdue') of(id).late.push(t);
      }
    }
    if (hold) continue;
    for (const id of new Set(t.owners)) of(id).owner.push(t);
    for (const id of new Set(t.approvers)) of(id).approver.push(t);
    for (const id of new Set(blockersOf(t, null).flatMap((x) => x.who))) of(id).blocking.push(t);
    for (const s of t.steps)
      if (!stepDone(s.status)) for (const id of new Set(s.owners)) of(id).steps += 1;
  }
  return load;
}

/** Letters only, lower case, without accents. */
const plainWords = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

/** One letter added, dropped or changed ("vekas" for "vekaz"). */
function oneOff(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
      continue;
    }
    if (++edits > 1) return false;
    if (a.length > b.length) i++;
    else if (b.length > a.length) j++;
    else {
      i++;
      j++;
    }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}

/**
 * The people a question names, by a part of their name ("Florence", "Nabor Etienne") or a
 * near miss of five letters or more ("Vekas"). At most three; more is not a question about a
 * person.
 */
export function peopleNamed(question: string, people: readonly { id: string; name: string }[]) {
  const asked = plainWords(question).filter((w) => w.length >= 3);
  const found = people.filter((p) =>
    plainWords(p.name)
      .filter((w) => w.length >= 3)
      .some((part) =>
        asked.some((w) => w === part || (part.length >= 5 && w.length >= 5 && oneOff(w, part))),
      ),
  );
  return found.length <= 3 ? found : [];
}

/**
 * Everything one person has on the board, project by project with its name, for a question
 * that names them. The model answers about the person from this block alone.
 */
export function personFocus(
  person: { id: string; name: string },
  tasks: readonly WorkTask[],
  today: string,
): string[] {
  const l = peopleLoad(tasks, today).get(person.id);
  const row = (t: WorkTask) => {
    const s = dueState(t, today);
    const due =
      s.kind === 'none'
        ? 'no date'
        : onHold(t)
          ? 'on hold'
          : s.kind === 'overdue'
            ? `LATE by ${days(s.days)}`
            : s.kind === 'today'
              ? 'due TODAY'
              : `due in ${days(s.days)}`;
    return `   - "${t.name}" | ${t.status || 'no status'} | ${due}`;
  };
  const block = (title: string, list: readonly WorkTask[]) => [
    `  ${title}: ${list.length}`,
    ...list.map(row),
  ];
  if (!l) return [`About ${person.name}: the board has no open project with them on it.`];
  return [
    `About ${person.name}, from the board (complete; answer about them from this block):`,
    ...block('responsible for, active', l.responsible),
    ...block('of those LATE', l.late),
    ...block('responsible for, on hold', l.hold),
    ...block('owner of', l.owner),
    ...block('approver of', l.approver),
    `  waited on for (projects the board says wait on them): ${l.blocking.length}`,
    ...l.blocking.map((t) => {
      const what = blockersOf(t, null)
        .filter((x) => x.who.includes(person.id))
        .map((x) => short(x.what, 160))
        .join('; ');
      return `${row(t)} | waits for: ${what}`;
    }),
    `  open steps with their name: ${l.steps}`,
  ];
}

/**
 * The numbers the model must not work out itself: totals, and what each person has. A project
 * on hold is never counted as overdue.
 */
export function boardSummary(
  tasks: readonly WorkTask[],
  today: string,
  nameOf: (id: string) => string,
  /** The ref of each task (by id), to say exactly which ones a number counts. */
  refOf: (id: string) => string | undefined = () => undefined,
): string[] {
  const which = (list: readonly WorkTask[]) => {
    const refs = list.flatMap((t) => refOf(t.id) ?? []);
    return refs.length ? `: ${refs.map((x) => `[${x}]`).join(' ')}` : '';
  };
  const active = tasks.filter((t) => !onHold(t));
  const held = tasks.length - active.length;
  const state = (t: WorkTask) => dueState(t, today);
  const overdue = active.filter((t) => state(t).kind === 'overdue');
  const dueToday = active.filter((t) => state(t).kind === 'today');
  const soon = active.filter((t) => {
    const s = state(t);
    return s.kind === 'ahead' && s.days <= 7;
  });
  const undated = active.filter((t) => state(t).kind === 'none').length;

  const load = peopleLoad(tasks, today);
  const people = [...load.entries()]
    .map(([id, l]) => ({ name: nameOf(id), ...l }))
    .filter((p) => p.name !== 'someone')
    .sort(
      (a, b) =>
        b.responsible.length - a.responsible.length ||
        b.steps - a.steps ||
        a.name.localeCompare(b.name),
    );
  const n = (list: readonly WorkTask[]) => `${list.length}${which(list)}`;

  return [
    `- open projects: ${tasks.length} (${active.length} active, ${held} on hold)`,
    `- LATE (deadline passed, not on hold): ${n(overdue)}`,
    `- due today (not late yet): ${n(dueToday)}`,
    `- due in the next 7 days, after today: ${n(soon)}`,
    `- due this week in all (today and the next 7 days): ${dueToday.length + soon.length}`,
    `- on hold: ${n(tasks.filter(onHold))}`,
    `- active without any date: ${undated}`,
    ...(people.length
      ? [
          'Per person, active projects only (on hold apart). "waited on" means the board names them as the one a blocked project waits on:',
          ...people.map((p) =>
            [
              `- ${p.name}: responsible for ${n(p.responsible)}`,
              `of those LATE ${n(p.late)}`,
              p.hold.length > 0 && `responsible on hold ${n(p.hold)}`,
              `owner of ${n(p.owner)}`,
              `approver of ${n(p.approver)}`,
              `waited on for ${n(p.blocking)}`,
              `${p.steps} open steps`,
            ]
              .filter(Boolean)
              .join('; '),
          ),
        ]
      : []),
  ];
}

/** A delivered project, as Creative Hub's copy of the board has it. */
export interface DeliveredProject {
  name: string;
  brand: string | null;
  category: string | null;
  status: string | null;
  finalDeadline: string | null;
  /** When the item was made on Monday (ISO date). */
  createdOn: string | null;
}

/** What the model may narrow the delivered projects by. */
export interface DeliveredFilter {
  words: readonly string[];
  from: string | null;
  to: string | null;
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
/** Lower case, without accents: "Costeña" is found by "costena". */
const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** The day a delivered project counts for: its final deadline, else when it was started. */
const deliveredDay = (p: DeliveredProject) => p.finalDeadline ?? p.createdOn;

/**
 * The delivered projects the model asked for: in the period (by final deadline), having every
 * word in the name, brand or type. When no project has every word, the ones with any of them,
 * and `loose` says so.
 */
export function filterDelivered<T extends DeliveredProject>(
  all: readonly T[],
  filter: DeliveredFilter,
): { found: T[]; loose: boolean } {
  const from = filter.from && ISO_DAY.test(filter.from) ? filter.from : null;
  const to = filter.to && ISO_DAY.test(filter.to) ? filter.to : null;
  const inPeriod = all.filter((p) => {
    if (!from && !to) return true;
    const day = deliveredDay(p);
    return !!day && (!from || day >= from) && (!to || day <= to);
  });
  const words = filter.words.map((w) => plain(w.trim())).filter((w) => w.length > 1);
  if (!words.length) return { found: inPeriod, loose: false };
  const text = (p: T) => plain(`${p.name} ${p.brand ?? ''} ${p.category ?? ''}`);
  const every = inPeriod.filter((p) => words.every((w) => text(p).includes(w)));
  if (every.length) return { found: every, loose: false };
  return { found: inPeriod.filter((p) => words.some((w) => text(p).includes(w))), loose: true };
}

/**
 * Delivered projects as lines under a heading per month ("2026-11, 12 projects"), newest
 * first, so a question about a month reads one block instead of comparing dates.
 */
export function deliveredByMonth(
  list: readonly { ref: string; project: DeliveredProject }[],
): string[] {
  const months = new Map<string, string[]>();
  for (const { ref, project } of list) {
    const month = deliveredDay(project)?.slice(0, 7) ?? 'no date';
    months.set(month, [...(months.get(month) ?? []), deliveredLine(ref, project)]);
  }
  return [...months.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .flatMap(([month, lines]) => [
      `${month} (${lines.length} ${lines.length === 1 ? 'project' : 'projects'}):`,
      ...lines,
    ]);
}

export function deliveredLine(ref: string, p: DeliveredProject): string {
  return [
    `- [${ref}] "${p.name}"`,
    p.brand && `brand: ${p.brand}`,
    p.category && `type: ${p.category}`,
    p.status && `status: ${p.status}`,
    p.finalDeadline && `final deadline: ${p.finalDeadline}`,
    p.createdOn && `started: ${p.createdOn}`,
  ]
    .filter(Boolean)
    .join(' | ');
}

const weekday = (iso: string) =>
  new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: 'UTC' }).format(
    new Date(`${iso}T12:00:00Z`),
  );

export function generalInstructions(opts: {
  person: { name: string; email: string };
  role: 'admin' | 'employee';
  today: string;
  /** `boardSummary` of the projects below. */
  summary: readonly string[];
  /** Open projects the person may ask about: `projectSections` of their `projectLine`s. */
  projects: readonly string[];
  /** How many open projects that is. */
  projectCount: number;
  /** Requests in Creative Hub the person may ask about, one line each, starting with the ref. */
  requests: readonly string[];
  /** Admins: the people with a Creative Hub account, one line each. */
  people?: readonly string[];
  /** Admins: how many delivered projects there are; they are listed only when asked for. */
  deliveredCount?: number;
  /** The delivered projects (`deliveredByMonth`), once the model asked for them. */
  delivered?: readonly string[];
  /** What the list above was narrowed to, in words ("with the words Jumex, shipper"). */
  deliveredNote?: string;
  /** Projects or requests read in full for this question (after a `lookup`). */
  details?: readonly string[];
  /** `personFocus` of the people the question names. */
  focus?: readonly string[];
  /** Nothing more can be read: the answer must come now. */
  final?: boolean;
}): string {
  const { person, role, today, summary, projects, requests, people, details, final } = opts;
  const admin = role === 'admin';
  const deliveredRule = !admin
    ? '- Delivered (finished) projects are not available here. Asked about one, say so.'
    : opts.delivered
      ? '- The delivered (finished) projects you asked for are below, before the open ones, under a heading per month (the month of their final deadline; the day they were handed over is not recorded, say so when it matters). Asked about a month, read that block only. Their dates are in the past because they are done, never because they are late. The list is already narrowed to what you asked for: give every line of it, and leave one out only when it clearly is not what was asked (say which and why). A status of Canceled/Rejected means it was cancelled, not delivered. Answer only from the lines given; when the list is empty, say that none was found.'
      : `- Only open projects are listed. There are also ${opts.deliveredCount ?? 0} delivered (finished) projects, not shown. When the question is, or could be, about finished or past work ("what did we deliver in November?", "have we done a shipper for Jumex before?"), or about a project name that is not in the lists below, leave \`reply\` empty, set \`delivered\` to true and narrow it: \`deliveredWords\` with one to three distinctive words (a brand as the board writes it, a kind of work, a word of the name) and \`deliveredFrom\` / \`deliveredTo\` for the period asked about ("in November" is the first to the last day of that month of this year). They will be given to you. Never say a project does not exist before checking the delivered ones.`;
  return [
    `You are the assistant of Creative Hub, the request app of the in-house creative team at Vilore Foods (La Costeña USA). You talk with ${person.name} (${person.email}) about the team's work as a whole: which projects there are, where each stands, what is late or due, who has what, what is blocking, what was said in Slack, which files are in Drive, and the requests sent through Creative Hub. Today is ${weekday(today)}, ${today} (Texas).`,
    '',
    'Rules (strict):',
    "- Use only the facts below: the team's Monday board, the projects' Slack channels (the daily summary), their Drive folders and Creative Hub's own records. They are everything you know. Never guess progress, dates, people or files.",
    admin
      ? '- They are an admin: they may ask about any project, any request and any person ("what is late?", "what does Florence have?", "what did Ana send this month?").'
      : '- They are not an admin: below are only their own projects (the ones in their chat list) and their own requests. Answer about those only. When they ask about other projects, other people or the whole board, say they can ask about their own projects here and that an admin sees everything.',
    '- Dates are already worked out for you. Each date says what it means today: "OVERDUE by N days", "due TODAY" or "in N days". Never compare dates or count days yourself.',
    '- The open projects are listed under headings: LATE, DUE TODAY, DUE IN THE NEXT 7 DAYS, LATER, NO DATE, ON HOLD. Each heading has its count. Asked what is late or overdue, answer with exactly the projects under "LATE": every one of them, and none from another heading. A project due today is not late. Asked what is due "this week" or "soon", answer with exactly the ones under "DUE TODAY" and "DUE IN THE NEXT 7 DAYS". A project under LATER or NO DATE is never late and never "this week".',
    '- Projects ON HOLD are paused, not late. Asked what is late, leave them out and add one closing line with how many are on hold. Asked about on hold, list them.',
    '- For "how many" and "who has the most", use the numbers under "Summary"; they are exact. When you count something the summary does not have, count the lines carefully and name what you counted.',
    '- A person can be on a project as responsible, owner, approver, or on its open steps; the "Per person" lines of the summary list each by ref, and a block "About <name>" is given for a person the question names: answer about that person from their block, it is complete. Asked what someone "has" or "is working on", give exactly the projects they are responsible for, then, shortly, the ones where they are owner or approver, saying which. Asked what of theirs is late, give exactly their "LATE" ones. Asked what someone is blocking or holding up, give exactly their "waited on for" projects with what each waits for; being responsible or owner is not blocking. When that list is empty, say the board shows nothing waiting on them. A name may be given in part or misspelled ("Flo", "Vekas"): use the one person it clearly means; when two fit, ask which.',
    '- Find a project by any part of its name, its number (e.g. "245"), brand or type. When several fit, list them shortly and ask which.',
    `- The lists give one line per project or request. When that is not enough (the brief, the files in Drive, who is in the Slack channel, every step and its owner, the full last comment), leave \`reply\` empty and put the refs you need in \`lookup\` (at most ${GENERAL_LOOKUP_MAX}); they will be read in full and given to you. Never ask for a ref that is not listed.`,
    deliveredRule,
    '- The refs in square brackets ([P3], [R1], [D12]) are only for `lookup`. Never write a ref in `reply`; call a project by its name.',
    '- A project on the board and the request it came from share the project number; treat them as one thing.',
    '- "Blocked" comes from the board: the status of the project and its steps. Name the person and the step or status. When a line has no "blocked", the board shows nothing blocking it; say so plainly.',
    '- You cannot change anything on Monday, Drive or Slack, or in Creative Hub. For a change, say who to ask or where to do it.',
    '- Give links only as written below, each on its own line, and only when asked or when it helps. When a link is not below, say so; never make one up.',
    '- Reply in the language their latest message is written in. Short and friendly. Plain punctuation: no em dashes (—).',
    '- For a list, one short sentence with the count, then one line per project as "- **Project name**: status, deadline and how late, who is responsible, blocker", most overdue first. Put a board status in double square brackets, e.g. [[In Progress]], exactly as the board has it. When more than 15 fit, give the count, the 15 that matter most, and say they can ask for the rest or narrow it (by person, brand or group). Otherwise answer exactly what was asked and stop.',
    ...(final
      ? [
          '- You have been given everything that can be read. Answer now in `reply`, from what is below; leave `lookup` empty and `delivered` false. When it still does not answer the question, say what is missing.',
        ]
      : []),
    ...(details?.length ? ['', 'Read in full for this question:', ...details] : []),
    ...(opts.focus?.length ? ['', ...opts.focus] : []),
    // What was asked for comes before the long lists, where it is read first.
    ...(opts.delivered
      ? [
          '',
          `Delivered projects${opts.deliveredNote ? ` ${opts.deliveredNote}` : ''}, newest first:`,
          ...(opts.delivered.length ? opts.delivered : ['- none found']),
        ]
      : []),
    '',
    `Summary of the open projects${admin ? '' : ' (theirs)'}:`,
    ...summary,
    '',
    `Open projects on the team's board${admin ? '' : ' (theirs)'}, ${opts.projectCount}, under a heading for where each stands today:`,
    ...(projects.length ? projects : ['- none']),
    '',
    `Requests in Creative Hub${admin ? ' (everyone’s, newest first)' : ' (theirs, newest first)'}, ${requests.length}:`,
    ...(requests.length ? requests : ['- none']),
    ...(people
      ? [
          '',
          `People with a Creative Hub account, ${people.length}:`,
          ...(people.length ? people : ['- none']),
        ]
      : []),
  ].join('\n');
}
