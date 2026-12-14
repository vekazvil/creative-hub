import { describe, expect, it } from 'vitest';

import { assessComplexity } from './complexity';
import { processPlan } from './process';
import { projectTasks, workflowRoles } from './project-plan';
import { WORK_TYPES, getWorkType } from './work-types';

const type = (id: string) => getWorkType(id)!;

describe('assessComplexity', () => {
  it('keeps a plain request simple, whatever else it involves', () => {
    expect(assessComplexity(type('deck'), { values: {} })).toEqual({
      level: 'simple',
      signals: [],
    });
    expect(
      assessComplexity(type('pos'), {
        values: { retailer_and_stores: 'Walmart', who_prints_it: 'PrintCo' },
      }),
    ).toEqual({ level: 'simple', signals: ['retailer', 'vendor', 'produced'] });
    // Packaging has its legal review, but it is not complex by itself.
    expect(assessComplexity(type('pack'), { values: {} })).toMatchObject({
      level: 'simple',
      signals: expect.arrayContaining(['packaging']),
    });
  });

  it('calls campaigns, videos and long presentations complex', () => {
    expect(assessComplexity(type('campaign'), { values: {} }).level).toBe('complex');
    expect(assessComplexity(type('video'), { values: {} }).level).toBe('complex');
    expect(assessComplexity(type('deck'), { values: { slide_count: '45' } })).toEqual({
      level: 'complex',
      signals: ['many_deliverables'],
    });
    expect(assessComplexity(type('deck'), { values: { slide_count: '12' } }).level).toBe('simple');
  });

  it('reads vendors and retailers from the outside contacts', () => {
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
    const values = {
      where_it_will_run: ['TV'],
      outside_contacts: ['Vendor|Dana|Studio|d@x.test||'],
    };
    const video = projectTasks(type('video'), { values }, 'Spot', { tailored: true });
    expect(video[0]).toBe('Spot – Kickoff');
    expect(video).toContain('Spot – Vendor specs and quote');
    expect(video).toContain('Spot – Review');
    expect(video).toContain('Spot – Stakeholder approval');
    // A retailer and a printer alone do not make the work complex.
    const pos = { retailer_and_stores: 'Walmart', who_prints_it: 'PrintCo' };
    expect(projectTasks(type('pos'), { values: pos }, 'Shipper', { tailored: true })).toEqual(
      projectTasks(type('pos'), { values: pos }, 'Shipper'),
    );
  });

  it('sends every packaging project to legal, by name', () => {
    const plain = projectTasks(type('pack'), { values: {} }, 'Box');
    const tailored = projectTasks(type('pack'), { values: {} }, 'Box', {
      tailored: true,
      people: { legal: 'David Calderon', packaging: 'Victor Gonzalez' },
    });
    expect(tailored).toContain('Box – Legal review (Victor Gonzalez)');
    expect(tailored).not.toContain('Box – Stakeholder approval');
    expect(tailored.filter((t) => !t.includes('Legal review'))).toEqual(plain);
    expect(workflowRoles(type('pack'), { values: {} })).toEqual(['packaging']);
  });

  it('names finance and legal on the tasks of a complex request', () => {
    const data = {
      values: { legal_or_compliance_check: 'Yes' },
      pieces: [{ type: 'pos', values: {} }],
    };
    const tasks = projectTasks(type('campaign'), data, 'Launch', {
      tailored: true,
      people: { finance: 'Angeles Centeno', legal: 'David Calderon' },
    });
    expect(tasks).toContain('Launch – Legal review (David Calderon)');
    expect(workflowRoles(type('campaign'), data)).toContain('legal');
  });

  it('wraps a campaign in the project tasks', () => {
    const data = { values: {}, pieces: [{ type: 'social', values: {} }] };
    const tasks = projectTasks(type('campaign'), data, 'Launch', { tailored: true });
    expect(tasks[0]).toBe('Launch – Budget approval (Finance)');
    expect(tasks[1]).toBe('Social media – Kickoff');
    expect(tasks.at(-1)).toBe('Launch – Stakeholder approval');
  });
});
