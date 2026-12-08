import { describe, expect, it } from 'vitest';

import {
  blockersOf,
  rolesOn,
  taskLine,
  tasksOf,
  toWorkTask,
  workInstructions,
  type WorkTask,
} from './my-work';

const people = (title: string, ids: string[]) => ({
  title,
  type: 'people',
  text: '',
  peopleIds: ids,
});
const text = (title: string, type: string, value: string) => ({
  title,
  type,
  text: value,
  peopleIds: [],
});

const item = (over: Partial<Parameters<typeof toWorkTask>[0]> = {}) =>
  toWorkTask({
    id: '1',
    name: '01.07 – LC – Pizza Expo banner',
    url: 'https://x.monday.com/boards/1/pulses/1',
    groupTitle: '📝 Production',
    columns: [
      text('🚦 Status', 'status', 'In Progress'),
      text('⚡ Priority', 'status', 'High'),
      text('✏️ Draft Due Date', 'date', '2026-12-10'),
      text('🏁 Final Deadline', 'date', '2026-12-15'),
      people('👑 Owner', ['10']),
      people('🙋 Responsible', ['20']),
      people('🪙 Approver', ['30']),
    ],
    updates: [{ at: '2026-12-05T10:00:00Z', author: 'Florence', text: 'Copy is with Ana' }],
    subitems: [
      {
        name: 'Pizza Expo banner – Copy',
        columns: [text('Status', 'status', 'On Progress'), people('Owner', ['40'])],
      },
      {
        name: 'Pizza Expo banner – Design',
        columns: [text('Status', 'status', 'Not Started'), people('Owner', ['20'])],
      },
    ],
    ...over,
  });

describe('my work', () => {
  it('reads a board item as a task with its steps', () => {
    const t = item();
    expect(t.group).toBe('Production');
    expect(t.status).toBe('In Progress');
    expect(t.finalDeadline).toBe('2026-12-15');
    expect(t.steps.map((s) => s.name)).toEqual(['Copy', 'Design']);
    expect(rolesOn(t, '20')).toEqual(['responsible', 'step: Design']);
  });

  it('says who a step waits on: the earlier step that is not done', () => {
    const blockers = blockersOf(item(), '20');
    expect(blockers).toEqual([
      { what: 'Step "Copy" is On Progress, before your step', who: ['40'] },
    ]);
    // The copywriter is not blocked by a later step.
    expect(blockersOf(item(), '40')).toEqual([]);
  });

  it('reads blockers from the status of the task', () => {
    const waiting = item({
      columns: [
        text('🚦 Status', 'status', 'For Feedback'),
        people('👑 Owner', ['10']),
        people('🙋 Responsible', ['20']),
      ],
      subitems: [],
    });
    expect(blockersOf(waiting, '20')[0]).toEqual({
      what: "Waiting for the requester's feedback (For Feedback)",
      who: ['10'],
    });
  });

  it('lists a person’s open tasks only, soonest first', () => {
    const tasks: WorkTask[] = [
      item({ id: 'a' }),
      item({
        id: 'b',
        columns: [text('🚦 Status', 'status', 'Done'), people('🙋 Responsible', ['20'])],
      }),
      item({
        id: 'c',
        columns: [
          text('🚦 Status', 'status', 'Planning'),
          text('🏁 Final Deadline', 'date', '2026-12-09'),
          people('🙋 Responsible', ['20']),
        ],
        subitems: [],
      }),
      item({
        id: 'd',
        columns: [text('🚦 Status', 'status', 'Planning'), people('🙋 Responsible', ['99'])],
        subitems: [],
      }),
    ];
    expect(tasksOf(tasks, '20').map((t) => t.id)).toEqual(['c', 'a']);
  });

  it('keeps an employee to their own work and lets an admin see the board', () => {
    const base = {
      person: { name: 'Flo', email: 'f@x.com' },
      today: '2026-12-07',
      onMonday: true,
      own: [],
    };
    expect(workInstructions({ ...base, role: 'employee' })).toContain('only about their own tasks');
    const admin = workInstructions({ ...base, role: 'admin', board: ['- "A": Planning'] });
    expect(admin).toContain('Every open task on the board (1)');
  });
  it('gives an admin each board task with its own link and last update', () => {
    const line = taskLine(item(), (id) => `P${id}`, ['Slack conversation so far: logo is late']);
    expect(line).toContain('Monday link: https://x.monday.com/boards/1/pulses/1');
    expect(line).toContain('last update on the board (2026-12-05, Florence): Copy is with Ana');
    expect(line).toContain('priority High; first draft 2026-12-10');
    expect(line).toContain('Slack conversation so far: logo is late');
    expect(taskLine(item({ url: null, updates: [] }), () => 'x')).not.toMatch(/link|last update/);
  });
});
