import { z } from 'zod';

/*
 * "My work": what a person has on the creative team's Monday board, how far each task is and
 * who or what they are waiting on. The board has no dependency column, so a blocker is read
 * from what the board does say: the status of the task (waiting for feedback, missing
 * materials, on hold, in review) and its steps (subitems, done top to bottom): a step of yours
 * waits while an earlier step of somebody else is not done.
 * Read only. An employee sees their own tasks; an admin sees every task.
 */

export interface WorkStep {
  name: string;
  status: string;
  /** Monday user ids. */
  owners: string[];
  due: string | null;
}

export interface WorkTask {
  id: string;
  name: string;
  url: string | null;
  group: string;
  status: string;
  priority: string;
  draftDue: string | null;
  finalDeadline: string | null;
  /** Monday user ids by role on the task. */
  owners: string[];
  responsible: string[];
  approvers: string[];
  lastUpdate: { at: string; author: string | null; text: string } | null;
  steps: WorkStep[];
}

/** One column of a Monday item, as the connector reads it. */
interface Column {
  title: string;
  type: string;
  text: string;
  peopleIds: string[];
}

const col = (columns: readonly Column[], title: RegExp, type?: string) =>
  columns.find((c) => title.test(c.title) && (!type || c.type === type));
const isoDate = (text: string | undefined) => /^\d{4}-\d{2}-\d{2}/.exec(text ?? '')?.[0] ?? null;

/** A board item as a task, by the Master Board's column titles. */
export function toWorkTask(item: {
  id: string;
  name: string;
  url: string | null;
  groupTitle: string;
  columns: readonly Column[];
  updates: readonly { at: string; author: string | null; text: string }[];
  subitems: readonly { name: string; columns: readonly Column[] }[];
}): WorkTask {
  const c = item.columns;
  return {
    id: item.id,
    name: item.name,
    url: item.url,
    group: item.groupTitle.replace(/^[^\p{L}\p{N}]+/u, '').trim(),
    status: col(c, /status/i, 'status')?.text ?? '',
    priority: col(c, /priority/i)?.text ?? '',
    draftDue: isoDate(col(c, /draft due/i)?.text),
    finalDeadline: isoDate(col(c, /final deadline/i)?.text),
    owners: col(c, /owner/i, 'people')?.peopleIds ?? [],
    responsible: col(c, /respons/i, 'people')?.peopleIds ?? [],
    approvers: col(c, /approver/i, 'people')?.peopleIds ?? [],
    lastUpdate: item.updates.find((u) => u.text) ?? null,
    steps: item.subitems.map((s) => ({
      name: s.name
        .split(/\s+[–-]\s+/)
        .pop()!
        .trim(),
      status: col(s.columns, /^status$/i)?.text ?? '',
      owners: [
        ...new Set(s.columns.filter((x) => x.type === 'people').flatMap((x) => x.peopleIds)),
      ],
      due: isoDate(col(s.columns, /^due date/i)?.text),
    })),
  };
}

const DONE = /^(done|approved|delivered|canceled\/rejected|cancelled)$/i;
export const stepDone = (status: string) => DONE.test(status.trim());
export const taskDone = (t: WorkTask) => DONE.test(t.status.trim()) || /delivered/i.test(t.group);

/** How the person is on the task: "responsible", "owner", "approver", "step: Design". */
export function rolesOn(task: WorkTask, personId: string): string[] {
  return [
    task.responsible.includes(personId) && 'responsible',
    task.owners.includes(personId) && 'owner',
    task.approvers.includes(personId) && 'approver',
    ...task.steps.filter((s) => s.owners.includes(personId)).map((s) => `step: ${s.name}`),
  ].filter((r): r is string => !!r);
}

/** The person's open tasks, the ones due soonest first (no date last). */
export function tasksOf(tasks: readonly WorkTask[], personId: string): WorkTask[] {
  const due = (t: WorkTask) => t.finalDeadline ?? t.draftDue ?? '9999';
  return tasks
    .filter((t) => !taskDone(t) && rolesOn(t, personId).length > 0)
    .sort((a, b) => due(a).localeCompare(due(b)));
}

export interface Blocker {
  /** What is in the way, in a few words. */
  what: string;
  /** Monday user ids of who it waits on; empty when the board does not say. */
  who: string[];
}

/**
 * What stands in the way of this task for this person (null person: for anyone). From the task's
 * status and its steps; an empty list means the board shows nothing blocking it.
 */
export function blockersOf(task: WorkTask, personId: string | null): Blocker[] {
  const out: Blocker[] = [];
  const others = (ids: string[]) => ids.filter((id) => id !== personId);
  const status = task.status.trim();
  if (/for feedback|requester review/i.test(status) || /revisions/i.test(task.group))
    out.push({
      what: `Waiting for the requester's feedback (${status || task.group})`,
      who: others(task.owners),
    });
  else if (/needs changes/i.test(status))
    out.push({ what: 'The requester asked for changes', who: others(task.responsible) });
  else if (/missing info/i.test(status))
    out.push({ what: 'Missing info or materials', who: others(task.owners) });
  else if (/on review/i.test(status))
    out.push({
      what: 'In review',
      who: others(task.approvers.length ? task.approvers : task.owners),
    });
  if (/on hold/i.test(status) || /on hold/i.test(task.group))
    out.push({ what: 'On hold', who: [] });

  // Steps run top to bottom: an open step of this person waits on the earlier open steps.
  const mine = task.steps.findIndex(
    (s) => !stepDone(s.status) && (personId === null || s.owners.includes(personId)),
  );
  task.steps.forEach((s, i) => {
    if (stepDone(s.status)) return;
    const flagged = /stuck|missing info|on hold|needs changes/i.test(s.status);
    const before = personId !== null && mine > i && others(s.owners).length > 0;
    if (flagged || before)
      out.push({
        what: `Step "${s.name}" is ${s.status || 'not done'}${before && !flagged ? ', before your step' : ''}`,
        who: others(s.owners),
      });
  });
  return out;
}

/** Steps and blockers listed per task; the rest is counted. */
const MAX_STEPS = 12;
export const MAX_BLOCKERS = 5;

const day = (iso: string | null) => iso ?? 'not set';
const short = (text: string, max: number) => {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat;
};

/** One task with everything known, for the model. `nameOf` turns a Monday user id into a name. */
export function describeTask(
  task: WorkTask,
  personId: string | null,
  nameOf: (id: string) => string,
  extra: readonly string[] = [],
): string {
  const names = (ids: string[]) => ids.map(nameOf).join(', ') || 'nobody yet';
  const all = blockersOf(task, personId);
  const blockers = all.slice(0, MAX_BLOCKERS);
  const step = (s: WorkStep) =>
    `${s.name} [${s.status || 'no status'}${s.owners.length ? `, ${names(s.owners)}` : ''}${s.due ? `, due ${s.due}` : ''}]`;
  // A campaign can have a hundred steps: past a dozen, only the open ones that matter are
  // listed (theirs, and the flagged ones), the rest is counted.
  const open = task.steps.filter((s) => !stepDone(s.status));
  const shown =
    task.steps.length <= MAX_STEPS
      ? task.steps
      : open
          .filter(
            (s) =>
              (personId !== null && s.owners.includes(personId)) ||
              /stuck|missing info|on hold|needs changes/i.test(s.status),
          )
          .slice(0, MAX_STEPS);
  return [
    `- "${task.name}"`,
    `   status on the board: ${task.status || 'none'} (group ${task.group || 'none'})${task.priority ? `, priority ${task.priority}` : ''}`,
    `   first draft: ${day(task.draftDue)}, final deadline: ${day(task.finalDeadline)}`,
    `   responsible: ${names(task.responsible)}; owner: ${names(task.owners)}; approver: ${names(task.approvers)}`,
    personId && `   their part: ${rolesOn(task, personId).join(', ')}`,
    task.steps.length === 0
      ? null
      : task.steps.length <= MAX_STEPS
        ? `   steps in order: ${shown.map(step).join(' → ')}`
        : `   steps: ${task.steps.length} in all, ${task.steps.length - open.length} done, ${open.length} open${shown.length ? `. Open steps that matter here: ${shown.map(step).join('; ')}` : ''}`,
    blockers.length
      ? `   blocked by: ${blockers.map((b) => `${b.what}${b.who.length ? ` (waiting on ${names(b.who)})` : ''}`).join('; ')}${all.length > blockers.length ? `; and ${all.length - blockers.length} more open steps before theirs` : ''}`
      : '   blocked by: nothing the board shows',
    task.lastUpdate &&
      `   last update on the board (${task.lastUpdate.at.slice(0, 10)}, ${task.lastUpdate.author ?? 'automation'}): ${short(task.lastUpdate.text, 400)}`,
    ...extra.map((e) => `   ${e}`),
    task.url && `   Monday link: ${task.url}`,
  ]
    .filter(Boolean)
    .join('\n');
}

/**
 * One line per task, for an admin's view of the whole board. It carries the task's own link and
 * last update, so a question about somebody else's task is not answered with one of theirs.
 */
export function taskLine(
  task: WorkTask,
  nameOf: (id: string) => string,
  extra: readonly string[] = [],
): string {
  const names = (ids: string[]) => ids.map(nameOf).join(', ');
  const blockers = blockersOf(task, null);
  const first = blockers.slice(0, 3);
  return `- "${task.name}": ${task.status || 'no status'}${task.priority ? `; priority ${task.priority}` : ''}; first draft ${day(task.draftDue)}; responsible ${names(task.responsible) || 'nobody'}; final ${day(task.finalDeadline)}${first.length ? `; blocked: ${first.map((b) => `${b.what}${b.who.length ? ` (${names(b.who)})` : ''}`).join(', ')}${blockers.length > first.length ? ` and ${blockers.length - first.length} more` : ''}` : ''}${task.lastUpdate ? `; last update on the board (${task.lastUpdate.at.slice(0, 10)}, ${task.lastUpdate.author ?? 'automation'}): ${short(task.lastUpdate.text, 240)}` : ''}${extra.length ? `; ${extra.join('; ')}` : ''}${task.url ? `; Monday link: ${task.url}` : ''}`;
}

export const workReplySchema = z.object({
  reply: z.string().describe('The answer, in the language of the question.'),
  about: z
    .string()
    .nullable()
    .describe(
      'The exact name, as written in the facts, of the one task this answer is about. null when it is about several tasks, a person, the whole board, or no task.',
    ),
});

export function workInstructions(opts: {
  person: { name: string; email: string };
  role: 'admin' | 'employee';
  today: string;
  /** False when the person was not found on Monday by their email. */
  onMonday: boolean;
  /** Their own tasks, described in full. */
  own: string[];
  /** Admins only: every open task on the board, one line each. */
  board?: string[];
  /** The task the conversation is about (the chip above the question), described in full. */
  focus?: string;
}): string {
  const { person, role, today, onMonday, own, board, focus } = opts;
  return [
    `You are the work assistant of ${person.name} (${person.email}) on the creative team at Vilore Foods (La Costeña USA). You talk with them about their work: what is on their plate, how far each task is, what is due, and who or what they are waiting on. Today is ${today} (Texas).`,
    '',
    'Rules (strict):',
    "- Use only the facts below, read from the team's Monday board (and the project's Slack channel where given). They are everything you know. Never guess progress, dates or people.",
    '- "Blocked by" comes from the board: the status of the task and its steps in order. When they ask who is blocking them, name the person and the step or status, and what would unblock it. When the board shows nothing blocking, say so plainly.',
    '- When they ask what to do first, order by deadline and by what is not blocked; say why in a few words.',
    role === 'admin'
      ? '- They are an admin: they may ask about any task or any person on the board ("what does Florence have?", "what is late?"). Answer from the board list below.'
      : '- They are an employee: answer only about their own tasks below. If they ask about tasks of other people or the whole board, say you can only show their own work, and that an admin sees everything.',
    '- They see what the conversation is about as a chip: one task, or "All projects". A question that names no task ("what is the priority?", "who has it?", "give me the link") is about the task in focus below, else the task you were just talking about. Answer for that task. When they name another task, or ask about everything, follow them.',
    '- You cannot change anything on Monday or Slack. For a change, say who to ask or where to do it.',
    '- Give a Monday link only as written below, on its own line, and only the link of the task they asked about. When that task has no link below, say so; never offer the link of another task in its place.',
    '- Of the comments on a task you know only its last update on the board (and the Slack lines where given). Asked for comments, give that one with its date and author, and say that the full thread is on Monday; when there is none below, say the task has no update yet.',
    '- Reply in the language their latest message is written in (an English question gets an English answer, whatever language the tasks or earlier messages are in). Short and friendly. Plain punctuation: no em dashes (—).',
    '- For an overview, one short sentence, then one line per task as "- **Task**: status, due date, blocker". Put the status in double square brackets, e.g. [[In Progress]], exactly as the board has it. Otherwise answer exactly what was asked and stop.',
    ...(focus ? ['', 'The task in focus right now (the chip), with everything known:', focus] : []),
    '',
    onMonday
      ? `Their open tasks (${own.length}), soonest deadline first:`
      : `They were not found on Monday by their email, so their own tasks cannot be shown. Say so only when they ask about their own work, and that ${role === 'admin' ? 'their Monday account must use the same email' : 'an admin can check that their Monday account uses the same email'}.${board ? ' Questions about the board or other people you still answer from the list below.' : ''}`,
    ...(onMonday ? (own.length ? own : ['- none']) : []),
    ...(board
      ? [
          '',
          `Every open task on the board (${board.length}):`,
          ...(board.length ? board : ['- none']),
        ]
      : []),
  ].join('\n');
}
