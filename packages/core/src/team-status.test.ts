import { describe, expect, it } from 'vitest';

import {
  renamedOnBoard,
  firstNames,
  formatTracked,
  lastHumanComment,
  readTeamStatus,
  teamPhase,
  teamStatusForAssistant,
  teamStatusLine,
  type MondayItemSnapshot,
} from './team-status';

describe('teamPhase', () => {
  it('reads the phase from the group first, then the status', () => {
    expect(teamPhase('🔄 Revisions / Adjustments by Requester', 'On Review')).toBe(
      'waiting_on_you',
    );
    expect(teamPhase('📝 Production', 'For Feedback')).toBe('waiting_on_you');
    expect(teamPhase('📝 Production', 'Missing Info/materials')).toBe('waiting_on_you');
    expect(teamPhase('📝 Production', 'Needs Changes')).toBe('waiting_on_you');
    expect(teamPhase('📝 Production', 'In Progress')).toBe('production');
    expect(teamPhase('📥 Brief & Planning', 'Planning')).toBe('planning');
    expect(teamPhase('📝 Production', 'On Review')).toBe('review');
    expect(teamPhase('✅ Delivered', 'Approved')).toBe('delivered');
    expect(teamPhase('⏸ On Hold', 'On hold')).toBe('on_hold');
    expect(teamPhase('📝 Production', 'Canceled/Rejected')).toBe('cancelled');
  });
});

describe('lastHumanComment', () => {
  it('skips automations, briefs and meeting notes', () => {
    const c = lastHumanComment([
      { id: '4', at: '2026-11-20T10:00:00Z', author: null, text: 'The due date is today.' },
      { id: '3', at: '2026-11-19T10:00:00Z', author: 'Project Meeting Sync', text: 'Sync Nov 19' },
      {
        id: '2',
        at: '2026-11-18T10:00:00Z',
        author: 'Nabor Etienne',
        text: '@Ana ¿confirmas el arte?',
      },
      {
        id: '1',
        at: '2026-11-17T10:00:00Z',
        author: 'Ana Sanchez',
        text: 'Short Details:\n\nBrief',
      },
    ]);
    expect(c).toMatchObject({ id: '2', author: 'Nabor Etienne' });
    expect(
      lastHumanComment([{ id: '1', at: 'x', author: 'Ana Sanchez', text: 'Short Details: x' }]),
    ).toBeNull();
  });
});

describe('teamStatusLine', () => {
  const item: MondayItemSnapshot = {
    groupTitle: '📝 Production',
    statusLabel: 'In Progress',
    responsible: ['Florence Delitzsch', 'Paula Vanesa Espinosa Salamanca'],
    finalDeadline: '2026-12-10',
    draftDue: null,
    updates: [],
  };
  it('says the status from the board and who has it', () => {
    expect(teamStatusLine(readTeamStatus(item))).toBe('In Progress · with Florence and Paula');
    expect(
      teamStatusLine(
        readTeamStatus({ ...item, groupTitle: '📥 Brief & Planning', statusLabel: 'Not started' }),
      ),
    ).toBe('Not started · with Florence and Paula');
    expect(teamStatusLine(readTeamStatus({ ...item, statusLabel: 'For Feedback' }))).toBe(
      'Waiting on you · For Feedback',
    );
    expect(teamStatusLine(readTeamStatus({ ...item, responsible: [] }))).toBe('In Progress');
  });
  it('falls back to our word for the phase when the board has no status', () => {
    expect(teamStatusLine(readTeamStatus({ ...item, statusLabel: null }))).toBe(
      'In production · with Florence and Paula',
    );
  });
  it('tells the assistant the time tracked on the board', () => {
    const tracked = (seconds: number, running = false) =>
      teamStatusForAssistant(readTeamStatus({ ...item, timeTracked: { seconds, running } }));
    expect(tracked(5400)).toContain('time tracked on the board so far: 1h 30m');
    expect(tracked(600, true)).toContain('10m (a timer is running now)');
    expect(tracked(0)).toContain('no time tracked on the board yet');
    expect(teamStatusForAssistant(readTeamStatus(item))).not.toContain('time tracked');
    expect(formatTracked(3600)).toBe('1h');
  });
  it('lists first names', () => {
    expect(firstNames(['Ana Sanchez', 'Nabor Etienne', 'Florence D'])).toBe(
      'Ana, Nabor and Florence',
    );
  });
});

describe('renamedOnBoard', () => {
  it('gives the new name when the team renamed the item', () => {
    expect(renamedOnBoard('01.08 – LC – For feedback notification', 'title 1')).toBe(
      'For feedback notification',
    );
    expect(renamedOnBoard('00-.40 – MULTI – Monday Workflow Update', 'Workflow')).toBe(
      'Monday Workflow Update',
    );
    expect(renamedOnBoard('Holiday banner v2', 'Holiday banner')).toBe('Holiday banner v2');
  });

  it('gives nothing when the name is still the request title', () => {
    expect(renamedOnBoard('01.08 – LC – title 1', 'title 1')).toBeNull();
    expect(renamedOnBoard('01.08 – LC – Title  1', 'title 1')).toBeNull();
    expect(renamedOnBoard(null, 'title 1')).toBeNull();
    expect(renamedOnBoard('01.08 – LC – ', 'title 1')).toBeNull();
  });
});
