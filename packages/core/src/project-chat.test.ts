import { describe, expect, it } from 'vitest';

import type { WorkTask } from './my-work';
import {
  chatTitleFrom,
  projectInstructions,
  projectTree,
  visibleProjects,
  type ProjectChatRef,
} from './project-chat';

const task = (id: string, over: Partial<WorkTask> = {}): WorkTask => ({
  id,
  name: `Project ${id}`,
  url: null,
  group: 'In Progress',
  status: 'Working on it',
  priority: '',
  draftDue: null,
  finalDeadline: null,
  owners: [],
  responsible: [],
  approvers: [],
  lastUpdate: null,
  steps: [],
  ...over,
});

const board = [
  task('1', { responsible: ['p1'], finalDeadline: '2026-12-20' }),
  task('2', { steps: [{ name: 'Design', status: '', owners: ['p1'], due: null }] }),
  task('3', { responsible: ['p2'], finalDeadline: '2026-12-12' }),
  task('4', { approvers: ['p3'], draftDue: '2026-12-15' }),
];
const ids = (list: readonly { id: string }[]) => list.map((t) => t.id);

describe('visibleProjects', () => {
  it('gives an employee only the projects they are on, or that came from their requests', () => {
    const r = visibleProjects({ role: 'employee', personId: 'p1' }, board, ['4']);
    expect(ids(r.mine)).toEqual(['4', '1', '2']);
    expect(r.all).toEqual([]);
  });

  it('gives an employee who is not on Monday the projects of their requests', () => {
    const r = visibleProjects({ role: 'employee', personId: null }, board, ['3']);
    expect(ids(r.mine)).toEqual(['3']);
  });

  it('gives an admin their own projects and everyone else’s, soonest deadline first', () => {
    const r = visibleProjects({ role: 'admin', personId: 'p1' }, board, []);
    expect(ids(r.mine)).toEqual(['1', '2']);
    expect(ids(r.all)).toEqual(['3', '4']);
  });
});

const chat = (
  id: string,
  item: string,
  at: string,
  name: string | null = null,
): ProjectChatRef => ({
  id,
  mondayItemId: item,
  projectName: name,
  title: `Chat ${id}`,
  lastMessageAt: at,
});

describe('projectTree', () => {
  const projects = visibleProjects({ role: 'employee', personId: 'p1' }, board, []);
  const known = new Map<string, { open: boolean; task: WorkTask | null }>(
    board.map((t) => [t.id, { open: true, task: t }]),
  );

  it('puts the chats in their project, newest first, and projects with chats first', () => {
    const nodes = projectTree(
      projects,
      [
        chat('a', '2', '2026-12-09T10:00:00Z'),
        chat('b', '2', '2026-12-10T09:00:00Z'),
        chat('c', '1', '2026-12-01T09:00:00Z'),
      ],
      known,
    );
    expect(nodes.map((n) => n.itemId)).toEqual(['2', '1']);
    // Two chats: a folder.
    expect(ids(nodes[0]!.chats)).toEqual(['b', 'a']);
    expect(nodes[0]!.phase).toBe('production');
  });

  it('keeps a finished project the person has chats in', () => {
    const nodes = projectTree(
      projects,
      [chat('a', '9', '2026-12-09T10:00:00Z', 'Old banner')],
      new Map([...known, ['9', { open: false, task: null }]]),
    );
    const done = nodes.find((n) => n.itemId === '9');
    expect(done).toMatchObject({ name: 'Old banner', finished: true, section: 'mine' });
  });

  it('leaves out an open project the person was taken off, chats and all', () => {
    const nodes = projectTree(projects, [chat('a', '3', '2026-12-09T10:00:00Z')], known);
    expect(nodes.map((n) => n.itemId)).not.toContain('3');
  });

  it('orders projects without chats by deadline', () => {
    const admin = visibleProjects({ role: 'admin', personId: 'p1' }, board, []);
    const nodes = projectTree(admin, [], known);
    expect(nodes.map((n) => [n.itemId, n.section])).toEqual([
      ['1', 'mine'],
      ['2', 'mine'],
      ['3', 'all'],
      ['4', 'all'],
    ]);
  });
});

describe('chatTitleFrom', () => {
  it('makes one short line', () => {
    expect(chatTitleFrom('  Where is\nthis project?  ')).toBe('Where is this project?');
    const long = chatTitleFrom('x'.repeat(80));
    expect(long).toHaveLength(60);
    expect(long.endsWith('…')).toBe(true);
    expect(chatTitleFrom('   ')).toBe('New chat');
  });
});

describe('projectInstructions', () => {
  it('names the project and says when the board could not be read', () => {
    const text = projectInstructions({
      person: { name: 'Ana', email: 'ana@x.com' },
      today: '2026-12-10',
      task: null,
      projectName: 'Holiday banners',
      request: null,
      finished: true,
    });
    expect(text).toContain('"Holiday banners"');
    expect(text).toContain('could not be read');
    expect(text).toContain('finished');
  });
});
