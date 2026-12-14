import { describe, expect, it } from 'vitest';

import {
  boardSummary,
  bucketOf,
  daysBetween,
  deliveredByMonth,
  dueState,
  filterDelivered,
  generalInstructions,
  generalLookups,
  peopleNamed,
  personFocus,
  projectLine,
  projectSections,
  sortForChat,
  stripRefs,
} from './general-chat';
import type { WorkTask } from './my-work';

const TODAY = '2026-12-14';
const NAMES: Record<string, string> = { '1': 'Florence', '2': 'Nabor', '3': 'Vekaz' };
const nameOf = (id: string) => NAMES[id] ?? 'someone';

const task = (over: Partial<WorkTask>): WorkTask => ({
  id: over.name ?? 'x',
  name: 'Project',
  url: null,
  group: 'Production',
  status: 'In Progress',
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

describe('generalLookups', () => {
  const known = new Set(['P1', 'P2', 'R1', 'R7', 'D3']);

  it('keeps only listed refs, cleaned up and without repeats', () => {
    expect(generalLookups([' p1 ', 'P1', 'R7', 'R9', 'X1', 'P2; drop'], known)).toEqual([
      'P1',
      'R7',
    ]);
    expect(generalLookups(['d3'], known)).toEqual(['D3']);
  });

  it('reads three at most', () => {
    expect(generalLookups(['P1', 'P2', 'R1', 'R7'], known)).toEqual(['P1', 'P2', 'R1']);
  });
});

describe('stripRefs', () => {
  it('takes refs out of an answer and leaves the rest', () => {
    expect(stripRefs('Yes. P37, **Monday Workflow** is late.')).toBe(
      'Yes. **Monday Workflow** is late.',
    );
    expect(stripRefs('- **P2 Beans Campaign**: late')).toBe('- **Beans Campaign**: late');
    expect(stripRefs('- **Beans Campaign** [P2]: late')).toBe('- **Beans Campaign**: late');
    expect(stripRefs('Version R2 of the file, 8oz jar, PR 12')).toBe(
      'Version R2 of the file, 8oz jar, PR 12',
    );
  });
});

describe('dates', () => {
  it('counts whole days', () => {
    expect(daysBetween('2026-12-14', '2026-12-24')).toBe(10);
    expect(daysBetween('2026-12-14', '2026-12-06')).toBe(-8);
  });

  it('uses the final deadline, else the first draft', () => {
    expect(dueState(task({ finalDeadline: '2026-12-06' }), TODAY)).toEqual({
      kind: 'overdue',
      days: 8,
      of: 'final',
    });
    expect(
      dueState(task({ finalDeadline: '2026-12-24', draftDue: '2026-12-01' }), TODAY).kind,
    ).toBe('ahead');
    expect(dueState(task({ draftDue: '2026-12-01' }), TODAY)).toMatchObject({
      kind: 'overdue',
      of: 'draft',
    });
    expect(dueState(task({}), TODAY).kind).toBe('none');
  });
});

describe('projectLine', () => {
  it('marks what is overdue and names people in every role', () => {
    const line = projectLine(
      'P1',
      task({
        name: 'Beans Campaign',
        finalDeadline: '2026-12-06',
        draftDue: '2026-12-20',
        responsible: ['2'],
        owners: ['1'],
        steps: [
          { name: 'Design', status: 'Done', owners: ['3'], due: null },
          { name: 'Copy', status: 'Stuck', owners: ['3'], due: null },
        ],
      }),
      TODAY,
      nameOf,
      { brand: 'La Costeña', category: 'Campaign' },
    );
    expect(line).toContain('[P1] "Beans Campaign"');
    expect(line).toContain('final deadline: 2026-12-06, OVERDUE by 8 days');
    expect(line).toContain('first draft: 2026-12-20, in 6 days');
    expect(line).toContain('responsible: Nabor | owner: Florence');
    expect(line).toContain('steps: 1 of 2 done; open steps with: Vekaz');
    expect(line).toContain('brand: La Costeña | type: Campaign');
    expect(line).toContain('blocked: Step "Copy" is Stuck (Vekaz)');
  });

  it('says on hold is not late and leaves Monday’s reminder out', () => {
    const line = projectLine(
      'P2',
      task({
        status: 'On hold',
        group: 'On Hold',
        finalDeadline: '2025-09-28',
        lastUpdate: { at: '2025-09-24T05:30:19Z', author: null, text: 'The due date is today.' },
      }),
      TODAY,
      nameOf,
    );
    expect(line).toContain('ON HOLD, not counted as late');
    expect(line).not.toContain('last update');
  });
});

describe('boardSummary', () => {
  const tasks = [
    task({ name: 'a', finalDeadline: '2026-12-06', responsible: ['3'], owners: ['1'] }),
    task({ name: 'b', finalDeadline: '2026-12-16', responsible: ['3', '2'] }),
    task({ name: 'c', status: 'On hold', finalDeadline: '2025-01-01', responsible: ['2'] }),
    task({ name: 'd' }),
    task({ name: 'e', finalDeadline: TODAY, status: 'On Review', approvers: ['1'] }),
  ];
  const refs: Record<string, string> = { a: 'P1', e: 'P2', b: 'P3', d: 'P4', c: 'P5' };

  it('counts late without the ones on hold, and says which', () => {
    const text = boardSummary(tasks, TODAY, nameOf, (id) => refs[id]).join('\n');
    expect(text).toContain('open projects: 5 (4 active, 1 on hold)');
    expect(text).toContain('LATE (deadline passed, not on hold): 1: [P1]');
    expect(text).toContain('due today (not late yet): 1: [P2]');
    expect(text).toContain('due in the next 7 days, after today: 1: [P3]');
    expect(text).toContain('due this week in all (today and the next 7 days): 2');
    expect(text).toContain('on hold: 1: [P5]');
    expect(text).toContain('active without any date: 1');
    expect(text).toContain('- Vekaz: responsible for 2: [P1] [P3]; of those LATE 1: [P1]');
    expect(text).toContain(
      '- Nabor: responsible for 1: [P3]; of those LATE 0; responsible on hold 1: [P5]',
    );
    // In review waits on the approver.
    expect(text).toContain('waited on for 1: [P2]');
  });

  it('lists late first and on hold last, each under its heading', () => {
    const sorted = sortForChat(tasks, TODAY);
    expect(sorted.map((t) => t.name)).toEqual(['a', 'e', 'b', 'd', 'c']);
    expect(sorted.map((t) => bucketOf(t, TODAY))).toEqual([
      'late',
      'today',
      'week',
      'undated',
      'hold',
    ]);
    const lines = projectSections(
      sorted,
      sorted.map((t) => `- ${t.name}`),
      TODAY,
    );
    expect(lines.join('\n')).toContain('LATE: deadline passed, not on hold (1):\n- a');
    expect(lines.join('\n')).toContain('ON HOLD: paused, not late (1):\n- c');
    expect(lines.join('\n')).not.toContain('LATER');
  });
});

describe('people in a question', () => {
  const people = Object.entries(NAMES).map(([id, name]) => ({ id, name: `${name} Smith` }));

  it('finds a person by part of the name or a near miss', () => {
    expect(peopleNamed('What does florence have?', people).map((p) => p.id)).toEqual(['1']);
    expect(peopleNamed('Is something late for Vekas?', people).map((p) => p.id)).toEqual(['3']);
    expect(peopleNamed('What is late?', people)).toEqual([]);
    // A shared last name is everyone: not a question about a person.
    expect(peopleNamed('the smith projects', people).length).toBe(3);
  });

  it('gives everything the person has, project by project', () => {
    const tasks = [
      task({ name: 'a', finalDeadline: '2026-12-06', responsible: ['3'] }),
      task({ name: 'b', status: 'On Review', approvers: ['3'], finalDeadline: '2026-12-20' }),
    ];
    const text = personFocus({ id: '3', name: 'Vekaz' }, tasks, TODAY).join('\n');
    expect(text).toContain('responsible for, active: 1\n   - "a" | In Progress | LATE by 8 days');
    expect(text).toContain('of those LATE: 1');
    expect(text).toContain('waited on for (projects the board says wait on them): 1');
    expect(text).toContain('"b" | On Review | due in 6 days | waits for: In review');
    expect(personFocus({ id: '9', name: 'Nobody' }, tasks, TODAY)[0]).toContain('no open project');
  });
});

describe('delivered projects', () => {
  const p = (
    name: string,
    brand: string,
    finalDeadline: string | null,
    createdOn = '2026-01-01',
  ) => ({
    name,
    brand,
    category: null,
    status: 'Approved',
    finalDeadline,
    createdOn,
  });
  const all = [
    p('December Newsletter', 'La Costeña', '2026-12-01'),
    p('Thanksgiving Newsletter Hero Image', 'La Costeña', '2026-11-09'),
    p('Costco Half Page Ad', 'Jumex', '2026-11-19'),
    p('Shipper Multimarca', 'La Costeña', null, '2026-11-02'),
  ];

  it('narrows by period and by every word, without minding accents', () => {
    const { found, loose } = filterDelivered(all, {
      words: ['la costena'],
      from: '2026-11-01',
      to: '2026-11-30',
    });
    expect(loose).toBe(false);
    // Without a final deadline, the day it was started counts.
    expect(found.map((x) => x.name)).toEqual([
      'Thanksgiving Newsletter Hero Image',
      'Shipper Multimarca',
    ]);
  });

  it('falls back to any of the words and says so', () => {
    const { found, loose } = filterDelivered(all, {
      words: ['Jumex', 'shipper'],
      from: null,
      to: null,
    });
    expect(loose).toBe(true);
    expect(found.map((x) => x.name)).toEqual(['Costco Half Page Ad', 'Shipper Multimarca']);
    expect(filterDelivered(all, { words: [], from: 'soon', to: null }).found.length).toBe(4);
  });

  it('lists them under a heading per month, newest first', () => {
    const lines = deliveredByMonth(all.map((project, i) => ({ ref: `D${i + 1}`, project })));
    expect(lines[0]).toBe('2026-12 (1 project):');
    expect(lines[2]).toBe('2026-11 (3 projects):');
    expect(lines[1]).toContain('[D1] "December Newsletter" | brand: La Costeña');
  });
});

describe('generalInstructions', () => {
  const base = {
    person: { name: 'Ana', email: 'ana@example.com' },
    today: TODAY,
    summary: ['- open projects: 1 (1 active, 0 on hold)'],
    projects: ['- [P1] "Spring promo" | status: In Progress'],
    projectCount: 1,
    requests: ['- [R1] "Spring promo" (Social)'],
  };

  it('lets an admin ask about anyone and offers the delivered projects', () => {
    const text = generalInstructions({
      ...base,
      role: 'admin',
      people: ['- Ana <ana@example.com>'],
      deliveredCount: 517,
    });
    expect(text).toContain('They are an admin');
    expect(text).toContain('Today is Monday, 2026-12-14');
    expect(text).toContain('People with a Creative Hub account, 1:');
    expect(text).toContain('517 delivered (finished) projects, not shown');
    expect(text).not.toContain('Delivered projects');
  });

  it('lists the delivered projects once asked for', () => {
    const text = generalInstructions({
      ...base,
      role: 'admin',
      deliveredCount: 1,
      delivered: ['2026-11 (1 project):', '- [D1] "Old promo"'],
      deliveredNote: 'with "promo" in the name, brand or type (exactly 1 of 1)',
      focus: ['About Ana: the board has no open project with them on it.'],
      final: true,
    });
    expect(text).toContain('Delivered projects with "promo" in the name, brand or type');
    // What was asked for is read before the long lists.
    expect(text.indexOf('Delivered projects with')).toBeLessThan(
      text.indexOf('Summary of the open'),
    );
    expect(text).toContain('About Ana:');
    expect(text).toContain('Answer now in `reply`');
  });

  it('keeps anyone else to their own work', () => {
    const text = generalInstructions({ ...base, role: 'employee' });
    expect(text).toContain('They are not an admin');
    expect(text).toContain('Delivered (finished) projects are not available here');
    expect(text).not.toContain('People with a Creative Hub account');
  });
});
