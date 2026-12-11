import { z } from 'zod';

import { rolesOn, type WorkTask } from './my-work';
import { teamPhase, type TeamPhase } from './team-status';

/*
 * Chat by project: the Chat tab lists the projects on the team's Monday board that a person may
 * see, and each project holds that person's own chats about it. Only rules here; the server
 * reads the board snapshot, the person's requests and their chats.
 */

export interface ProjectViewer {
  role: 'admin' | 'employee';
  /** Their Monday user id; null when nobody on Monday has their email. */
  personId: string | null;
}

const due = (t: WorkTask) => t.finalDeadline ?? t.draftDue ?? null;
const byDue = (a: WorkTask, b: WorkTask) =>
  (due(a) ?? '9999').localeCompare(due(b) ?? '9999') || a.name.localeCompare(b.name);

/**
 * Which open projects the person sees. Theirs: a role on the item, or the item came from a
 * request they may see (`linkedItemIds`). Everyone else's: admins only.
 */
export function visibleProjects(
  viewer: ProjectViewer,
  tasks: readonly WorkTask[],
  linkedItemIds: readonly string[],
): { mine: WorkTask[]; all: WorkTask[] } {
  const linked = new Set(linkedItemIds);
  const isMine = (t: WorkTask) =>
    linked.has(t.id) || (viewer.personId !== null && rolesOn(t, viewer.personId).length > 0);
  const mine = tasks.filter(isMine).sort(byDue);
  const all = viewer.role === 'admin' ? tasks.filter((t) => !isMine(t)).sort(byDue) : [];
  return { mine, all };
}

/** One of the person's chats about a project. */
export interface ProjectChatRef {
  id: string;
  mondayItemId: string;
  projectName: string | null;
  title: string;
  /** ISO. */
  lastMessageAt: string;
}

/** A project in the Chat tab's list. Two chats or more make it a folder. */
export interface ProjectNode {
  itemId: string;
  name: string;
  phase: TeamPhase;
  /** Final deadline, else first draft; ISO date. */
  due: string | null;
  section: 'mine' | 'all';
  /** Delivered or gone from the board; kept because the person has chats in it. */
  finished: boolean;
  /** Newest first. */
  chats: ProjectChatRef[];
}

/**
 * The list on the side: visible projects with the person's chats in them. A finished project
 * (`known` says the item is closed) stays while the person has chats in it. A project they can
 * no longer see but that is still open (taken off the task) is left out, chats and all.
 * Projects with chats come first, by their latest message; then the rest by deadline.
 */
export function projectTree(
  projects: { mine: readonly WorkTask[]; all: readonly WorkTask[] },
  chats: readonly ProjectChatRef[],
  known: ReadonlyMap<string, { open: boolean; task: WorkTask | null }>,
): ProjectNode[] {
  const byItem = new Map<string, ProjectChatRef[]>();
  for (const c of [...chats].sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt)))
    byItem.set(c.mondayItemId, [...(byItem.get(c.mondayItemId) ?? []), c]);

  const node = (t: WorkTask, section: ProjectNode['section']): ProjectNode => ({
    itemId: t.id,
    name: t.name,
    phase: teamPhase(t.group, t.status),
    due: due(t),
    section,
    finished: false,
    chats: byItem.get(t.id) ?? [],
  });
  const nodes = [
    ...projects.mine.map((t) => node(t, 'mine')),
    ...projects.all.map((t) => node(t, 'all')),
  ];
  const listed = new Set(nodes.map((n) => n.itemId));
  for (const [itemId, list] of byItem) {
    if (listed.has(itemId)) continue;
    const k = known.get(itemId);
    // Unknown (never in the snapshot) counts as finished too: nothing says it is open.
    if (k?.open) continue;
    const task = k?.task;
    nodes.push({
      itemId,
      name: task?.name ?? list[0]!.projectName ?? 'Project',
      phase: 'delivered',
      due: task ? due(task) : null,
      section: 'mine',
      finished: true,
      chats: list,
    });
  }
  const latest = (n: ProjectNode) => n.chats[0]?.lastMessageAt ?? '';
  const order = (a: ProjectNode, b: ProjectNode) => {
    const la = latest(a);
    const lb = latest(b);
    if (la || lb) return lb.localeCompare(la);
    return (a.due ?? '9999').localeCompare(b.due ?? '9999') || a.name.localeCompare(b.name);
  };
  return [
    ...nodes.filter((n) => n.section === 'mine').sort(order),
    ...nodes.filter((n) => n.section === 'all').sort(order),
  ];
}

export const projectReplySchema = z.object({
  reply: z.string().describe('The answer, in the language of the question.'),
});

/** The assistant of one project's chat. */
export function projectInstructions(opts: {
  person: { name: string; email: string };
  today: string;
  /** The project as `describeTask` writes it; null when the board could not be read. */
  task: string | null;
  projectName: string;
  /** What Creative Hub knows of the request the project came from, as facts; null if none. */
  request: string | null;
  /** Delivered, or no longer on the board. */
  finished: boolean;
}): string {
  const { person, today, task, projectName, request, finished } = opts;
  return [
    `You are the assistant for one project of the creative team at Vilore Foods (La Costeña USA): "${projectName}". You talk with ${person.name} (${person.email}) about this project only: where it is, what is due, who has it, what is blocking it, what was asked for, and what was said about it. Today is ${today} (Texas).`,
    '',
    'Rules (strict):',
    '- Talk about this project only. "It", "this" and any question without a name mean this project. When they ask about another project, say to open that project in the list on the left.',
    "- Use only the facts below, read from the team's Monday board, the project's Slack channel and the request it came from. They are everything you know. Never guess progress, dates or people.",
    '- "Blocked by" comes from the board: the status of the task and its steps in order. Name the person and the step or status, and what would unblock it. When the board shows nothing blocking, say so plainly.',
    '- You cannot change anything on Monday, Drive or Slack. For a change, say who to ask or where to do it.',
    '- Give links only as written below, each on its own line. When a link is not below, say so; never make one up.',
    '- Of the comments you know only the last update on the board and the Slack lines where given. Asked for comments, give those with their date and author, and say the full thread is on Monday or in Slack.',
    '- Reply in the language their latest message is written in. Short and friendly. Plain punctuation: no em dashes (—).',
    '- Put a status in double square brackets, e.g. [[In Progress]], exactly as the board has it. Answer exactly what was asked and stop.',
    ...(finished
      ? [
          '- This project is finished or no longer on the open board. Say so when it matters, and that what you know may be from before it was closed.',
        ]
      : []),
    '',
    task
      ? `The project on the team's board, with everything known:\n${task}`
      : "The team's board could not be read right now. Say so if they ask about its status, people or dates.",
    ...(request ? ['', 'The request in Creative Hub this project came from:', request] : []),
  ].join('\n');
}

/** A chat's name from its first question: one line, at most 60 characters. */
export function chatTitleFrom(question: string): string {
  const line = question.replace(/\s+/g, ' ').trim();
  if (!line) return 'New chat';
  return line.length > 60 ? `${line.slice(0, 59).trimEnd()}…` : line;
}
