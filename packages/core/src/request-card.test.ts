import { describe, expect, it } from 'vitest';

import {
  cardDates,
  cardFlag,
  cardStatus,
  initials,
  nextDue,
  sortCards,
  type CardRow,
} from './request-card';

const today = '2026-12-03';
const row = (r: Partial<CardRow> = {}): CardRow => ({
  status: 'created',
  firstDraftOn: null,
  finalFilesOn: null,
  ...r,
});

describe('cardFlag', () => {
  it('flags work the team waits on the requester for', () => {
    expect(cardFlag(row({ teamPhase: 'waiting_on_you', teamStatusLabel: 'For Feedback' }))).toBe(
      'review',
    );
    expect(
      cardFlag(row({ teamPhase: 'waiting_on_you', teamStatusLabel: 'Missing Info/materials' })),
    ).toBe('info');
    expect(cardFlag(row({ teamPhase: 'waiting_on_you', teamStatusLabel: 'Needs Changes' }))).toBe(
      'changes',
    );
  });

  it('shows no badge when nothing is asked, or when the work is closed', () => {
    expect(cardFlag(row({ teamPhase: 'production', teamStatusLabel: 'In Progress' }))).toBeNull();
    expect(cardFlag(row({ status: 'submitted' }))).toBeNull();
    expect(cardFlag(row({ status: 'draft', teamPhase: 'waiting_on_you' }))).toBeNull();
    expect(cardFlag(row({ teamPhase: 'delivered', teamStatusLabel: 'Missing Info' }))).toBeNull();
  });
});

describe('cardStatus', () => {
  it('shows our own status until the team has the request on their board', () => {
    expect(cardStatus(row({ status: 'pending_approval' }))).toEqual({
      from: 'own',
      status: 'pending_approval',
    });
    expect(cardStatus(row())).toEqual({ from: 'own', status: 'created' });
  });

  it('then shows the label and colour from the board', () => {
    expect(cardStatus(row({ teamStatusLabel: ' On Review ', teamStatusColor: '#FDAB3D' }))).toEqual(
      {
        from: 'team',
        label: 'On Review',
        color: '#fdab3d',
      },
    );
    expect(cardStatus(row({ teamStatusLabel: 'Planning', teamStatusColor: 'red' }))).toEqual({
      from: 'team',
      label: 'Planning',
      color: null,
    });
    // The item is on the board while the rest of the set-up is still running.
    expect(cardStatus(row({ status: 'approved', teamStatusLabel: 'Planning' })).from).toBe('team');
    expect(cardStatus(row({ status: 'failed', teamStatusLabel: 'Planning' })).from).toBe('own');
  });
});

describe('dates', () => {
  it('takes the dates the team planned on the board over the requester’s', () => {
    const r = row({
      firstDraftOn: '2026-12-08',
      finalFilesOn: '2026-12-15',
      teamFinalDeadline: '2026-12-18',
    });
    expect(cardDates(r, today)).toEqual({
      firstDraft: { date: '2026-12-08', late: false },
      finalFiles: { date: '2026-12-18', late: false },
    });
  });

  it('marks only a passed final date on open work as late', () => {
    const r = row({ firstDraftOn: '2026-11-20', finalFilesOn: '2026-12-01' });
    expect(cardDates(r, today).firstDraft?.late).toBe(false);
    expect(cardDates(r, today).finalFiles?.late).toBe(true);
    expect(cardDates({ ...r, teamPhase: 'delivered' }, today).finalFiles?.late).toBe(false);
    expect(cardDates({ ...r, status: 'draft' }, today).finalFiles?.late).toBe(false);
  });

  it('counts the first draft as next while it is ahead, then the final files', () => {
    expect(nextDue(row({ firstDraftOn: '2026-12-05', finalFilesOn: '2026-12-20' }), today)).toBe(
      '2026-12-05',
    );
    expect(nextDue(row({ firstDraftOn: '2026-12-01', finalFilesOn: '2026-12-20' }), today)).toBe(
      '2026-12-20',
    );
    expect(nextDue(row({ firstDraftOn: '2026-12-01' }), today)).toBe('2026-12-01');
    expect(nextDue(row(), today)).toBeNull();
  });
});

describe('sortCards', () => {
  it('puts review first, then info, then the closest due date, then no date', () => {
    const rows = [
      { id: 'later', ...row({ finalFilesOn: '2026-12-30' }) },
      { id: 'none', ...row() },
      { id: 'info', ...row({ teamPhase: 'waiting_on_you', teamStatusLabel: 'Missing Info' }) },
      { id: 'soon', ...row({ firstDraftOn: '2026-12-04', finalFilesOn: '2027-01-10' }) },
      {
        id: 'review-late',
        ...row({ teamPhase: 'waiting_on_you', finalFilesOn: '2026-12-20' }),
      },
      {
        id: 'review-soon',
        ...row({ teamPhase: 'waiting_on_you', finalFilesOn: '2026-12-06' }),
      },
      { id: 'overdue', ...row({ finalFilesOn: '2026-11-30' }) },
    ];
    expect(sortCards(rows, today).map((r) => r.id)).toEqual([
      'review-soon',
      'review-late',
      'info',
      'overdue',
      'soon',
      'later',
      'none',
    ]);
  });
});

describe('initials', () => {
  it('uses the first and the last name', () => {
    expect(initials('Florence Delitzsch')).toBe('FD');
    expect(initials('Paula Vanesa Espinosa')).toBe('PE');
    expect(initials(' ana ')).toBe('A');
    expect(initials('')).toBe('?');
  });
});
