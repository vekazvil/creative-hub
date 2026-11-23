import { describe, expect, it } from 'vitest';

import {
  firstNames,
  lastHumanComment,
  readTeamStatus,
  teamPhase,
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
  it('says the phase and who has it', () => {
    expect(teamStatusLine(readTeamStatus(item))).toBe('In production · with Florence and Paula');
    expect(teamStatusLine(readTeamStatus({ ...item, statusLabel: 'For Feedback' }))).toBe(
      'Waiting on you',
    );
    expect(teamStatusLine(readTeamStatus({ ...item, responsible: [] }))).toBe('In production');
  });
  it('lists first names', () => {
    expect(firstNames(['Ana Sanchez', 'Nabor Etienne', 'Florence D'])).toBe(
      'Ana, Nabor and Florence',
    );
  });
});
