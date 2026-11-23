import { describe, expect, it } from 'vitest';

import { groupOf, groupOpen } from './groups';

describe('groupOf', () => {
  it('puts each open request in one group, most pressing first', () => {
    expect(groupOf({ status: 'failed' })).toBe('blocked');
    expect(groupOf({ status: 'submitted', teamStatusLabel: 'Stuck' })).toBe('blocked');
    expect(groupOf({ status: 'submitted', teamStatusLabel: 'Missing Info/materials' })).toBe(
      'blocked',
    );
    expect(groupOf({ status: 'pending_approval' })).toBe('pending');
    expect(groupOf({ status: 'submitted', teamPhase: 'waiting_on_you' })).toBe('review');
    expect(groupOf({ status: 'submitted', teamPhase: 'production' })).toBe('progress');
    expect(groupOf({ status: 'submitted' })).toBe('progress');
  });

  it('keeps every group, in order, with the rows in their order', () => {
    const groups = groupOpen([
      { id: 1, status: 'submitted' as const, teamPhase: 'waiting_on_you' },
      { id: 2, status: 'failed' as const },
      { id: 3, status: 'submitted' as const, teamPhase: 'waiting_on_you' },
    ]);
    expect(groups.map((g) => g.id)).toEqual(['blocked', 'pending', 'review', 'progress']);
    expect(groups[2]!.rows.map((r) => r.id)).toEqual([1, 3]);
  });
});
