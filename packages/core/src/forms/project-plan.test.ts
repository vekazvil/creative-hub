import { describe, expect, it } from 'vitest';

import { assessComplexity } from './complexity';
import { processPlan } from './process';
import { projectTasks } from './project-plan';
import { WORK_TYPES, getWorkType } from './work-types';

const type = (id: string) => getWorkType(id)!;

describe('assessComplexity', () => {
  it('keeps a plain request simple', () => {
    expect(assessComplexity(type('deck'), { values: {} })).toEqual({
      level: 'simple',
      signals: [],
    });
    expect(
      assessComplexity(type('sell'), { values: { retailer_or_distributor: 'H-E-B' } }),
    ).toEqual({ level: 'simple', signals: ['retailer'] });
  });

  it('calls packaging, campaigns and two signals complex', () => {
    expect(assessComplexity(type('pack'), { values: {} }).level).toBe('complex');
    expect(assessComplexity(type('campaign'), { values: {} }).level).toBe('complex');
    const pos = assessComplexity(type('pos'), {
      values: { retailer_and_stores: 'Walmart', who_prints_it: 'PrintCo' },
    });
    expect(pos).toEqual({ level: 'complex', signals: ['retailer', 'vendor', 'produced'] });
  });

  it('counts many SKUs and outside contacts', () => {
    const many = Array.from({ length: 11 }, (_, i) => `SKU ${i}`);
    expect(assessComplexity(type('sell'), { values: { products: many } }).signals).toEqual([
      'many_skus',
    ]);
    expect(
      assessComplexity(type('sell'), { values: { products: many.join('\n') } }).signals,
    ).toEqual(['many_skus']);
    expect(
      assessComplexity(type('social'), { values: { outside_contacts: ['Vendor|Dana|Studio|||'] } })
        .signals,
    ).toEqual(['vendor']);
  });
});

describe('projectTasks', () => {
  it('gives every type exactly its steps when not tailored', () => {
    for (const t of WORK_TYPES) {
      const data = { values: {}, pieces: [{ type: 'social', values: {} }] };
      const before = processPlan(t, data).flatMap((p) =>
        p.steps.map((s) => `${p.piece ?? 'Title'} – ${s}`),
      );
      expect(projectTasks(t, data, 'Title')).toEqual(before);
    }
  });

  it('keeps a simple request the same when tailored', () => {
    expect(projectTasks(type('deck'), { values: {} }, 'Deck', { tailored: true })).toEqual(
      projectTasks(type('deck'), { values: {} }, 'Deck'),
    );
  });

  it('adds a follow-up after the kickoff for a contact nobody can reach', () => {
    const values = { outside_contacts: ['Retailer|Mike|Walmart|||email to follow'] };
    expect(projectTasks(type('sell'), { values }, 'Sheet')).toEqual([
      'Sheet – Kickoff',
      'Sheet – Follow up: Get contact details for Mike (Walmart)',
      'Sheet – Copy',
      'Sheet – Design',
    ]);
    expect(projectTasks(type('web'), { values }, 'Site')).toEqual([
      'Site – Follow up: Get contact details for Mike (Walmart)',
    ]);
  });

  it('builds the heavier workflow of a complex request', () => {
    const values = { retailer_and_stores: 'Walmart', who_prints_it: 'PrintCo' };
    expect(projectTasks(type('pos'), { values }, 'Shipper', { tailored: true })).toEqual([
      'Shipper – Kickoff',
      'Shipper – Budget approval (Finance)',
      'Shipper – Vendor specs and quote',
      'Shipper – Retailer specs',
      'Shipper – Copy',
      'Shipper – Design',
      'Shipper – Review',
      'Shipper – Stakeholder approval',
    ]);
    // Something is deployed: the approvals come before it.
    const ads = projectTasks(type('ads'), { values: { who_prints_it: 'x' } }, 'Ad', {
      tailored: true,
    });
    expect(ads.slice(-2)).toEqual(['Ad – Stakeholder approval', 'Ad – Deployment']);
    expect(projectTasks(type('pack'), { values: {} }, 'Box', { tailored: true })).toContain(
      'Box – Legal review',
    );
  });

  it('wraps a campaign in the project tasks', () => {
    const data = { values: {}, pieces: [{ type: 'social', values: {} }] };
    const tasks = projectTasks(type('campaign'), data, 'Launch', { tailored: true });
    expect(tasks[0]).toBe('Launch – Budget approval (Finance)');
    expect(tasks[1]).toBe('Social media – Kickoff');
    expect(tasks.at(-1)).toBe('Launch – Stakeholder approval');
  });
});
