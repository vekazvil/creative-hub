import { describe, expect, it } from 'vitest';

import { matchApprover, searchApprovers, type Approver } from './approvers';
import { applyIntakeTurn, emptyIntakeState } from './intake';

const PEOPLE: Approver[] = [
  { email: 'ana.ruiz@vilore.com', name: 'Ana Ruiz', title: 'Brand manager', active: true },
  { email: 'luis@vilore.com', name: 'Luis Gómez', active: true },
  { email: 'old@vilore.com', name: 'Old Person', active: false },
];

describe('approvers', () => {
  it('matches by email or exact name, active only', () => {
    expect(matchApprover(PEOPLE, 'ANA.RUIZ@vilore.com')?.name).toBe('Ana Ruiz');
    expect(matchApprover(PEOPLE, 'luis gomez')?.email).toBe('luis@vilore.com');
    expect(matchApprover(PEOPLE, 'Old Person')).toBeUndefined();
    expect(matchApprover(PEOPLE, 'Ana')).toBeUndefined();
  });

  it('searches name, title and email, prefix first', () => {
    expect(searchApprovers(PEOPLE, '').map((a) => a.name)).toEqual(['Ana Ruiz', 'Luis Gómez']);
    expect(searchApprovers(PEOPLE, 'brand').map((a) => a.name)).toEqual(['Ana Ruiz']);
    expect(searchApprovers(PEOPLE, 'gom').map((a) => a.name)).toEqual(['Luis Gómez']);
    expect(searchApprovers(PEOPLE, 'old')).toEqual([]);
  });

  it('chat answers for the point of contact must be someone on the list', () => {
    const state = { ...emptyIntakeState(), workType: 'sell' };
    const turn = (fieldId: string, v: string) => ({
      workType: null,
      mode: null,
      answers: [{ fieldId, values: [v], source: 'chat' as const, note: null }],
      stillMissing: [],
      question: null,
      reply: '',
      ready: false,
    });
    const ok = applyIntakeTurn(state, turn('point_of_contact', 'Ana Ruiz'), [], PEOPLE);
    expect(ok.state.values.point_of_contact).toBe('ana.ruiz@vilore.com');
    const bad = applyIntakeTurn(state, turn('point_of_contact', 'Somebody Else'), [], PEOPLE);
    expect(bad.rejected).toEqual(['point_of_contact']);
    expect(bad.state.values.point_of_contact).toBeUndefined();
    // The creative team assigns the approver; the chat cannot set it.
    const approver = applyIntakeTurn(state, turn('approver', 'Ana Ruiz'), [], PEOPLE);
    expect(approver.rejected).toEqual(['approver']);
  });
});
