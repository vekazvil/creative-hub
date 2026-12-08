import { describe, expect, it } from 'vitest';

import { processPlan, processSteps, subitemsText } from './process';
import { getWorkType } from './work-types';

const type = (id: string) => getWorkType(id)!;

describe('steps by type of work', () => {
  it('always starts with a kickoff', () => {
    for (const id of ['sell', 'pack', 'social', 'video', 'email', 'merch', 'photo'])
      expect(processSteps(type(id))[0]).toBe('Kickoff');
  });

  it('has no copy step when the requester supplies the copy', () => {
    expect(processSteps(type('email'))).toEqual(['Kickoff', 'Design', 'Deployment']);
    expect(processSteps(type('deck'))).toEqual(['Kickoff', 'Copy', 'Design']);
    expect(processSteps(type('deck'), { who_supplies_the_content: 'I send the content' })).toEqual([
      'Kickoff',
      'Design',
    ]);
  });

  it('reviews only complex or high-visibility work', () => {
    expect(processSteps(type('sell'))).not.toContain('Review');
    expect(processSteps(type('video'))).toContain('Review');
    expect(processSteps(type('social'))).not.toContain('Review');
    expect(processSteps(type('social'), { is_it_a_giveaway: 'Yes' })).toContain('Review');
  });

  it('has a deployment step only when something is published, sent or uploaded', () => {
    expect(processSteps(type('social'))).toContain('Deployment');
    expect(processSteps(type('ecom'))).toContain('Deployment');
    expect(processSteps(type('merch'))).toEqual(['Kickoff', 'Design']);
  });

  it('plans a campaign piece by piece, and leaves website work to its own process', () => {
    const plan = processPlan(type('campaign'), {
      values: {},
      pieces: [
        { type: 'social', values: {} },
        { type: 'email', values: {} },
      ],
    });
    expect(plan.map((p) => p.piece)).toEqual(['Social media', 'Email']);
    expect(plan[1]!.steps).toEqual(['Kickoff', 'Design', 'Review', 'Deployment']);
    expect(processSteps(type('web'))).toEqual([]);
    expect(subitemsText(type('sell'))).toBe('Kickoff → Copy → Design');
  });
});
