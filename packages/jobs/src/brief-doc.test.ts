import { buildBrief, getWorkType } from '@creative-hub/core';
import { describe, expect, it } from 'vitest';

import { briefDocHtml } from './brief-doc';
import { processSubitems } from './monday-project';

const type = getWorkType('event')!;
const data = {
  values: {
    title: 'Pizza Expo booth',
    brand: '01',
    objective: 'Bring <new> buyers to the booth',
    audience: 'Foodservice buyers',
    key_message: 'Line one\nLine two',
    priority: 'Urgent',
    owner: ['ana@vilore.com'],
    responsible: ['ana@vilore.com', 'nabor@vilore.com'],
    first_draft: '2026-12-01',
    final_files: '2026-12-08',
  },
};
const project = { number: '01.07', name: 'Pizza Expo booth' };
const brief = buildBrief(
  type,
  'new',
  data,
  'ana@vilore.com',
  [{ code: '01', short: 'LC', name: 'La Costeña', aliases: [] }],
  [{ email: 'ana@vilore.com', name: 'Ana Ruiz', active: true }],
);
const html = briefDocHtml({
  project,
  brief,
  subtasks: processSubitems(type, data, project.name),
});

describe('briefDocHtml', () => {
  it('follows the layout of the team brief document', () => {
    const headings = [...html.matchAll(/<h[12][^>]*>(.*?)<\/h[12]>/g)].map((m) => m[1]);
    expect(headings).toEqual([
      '📑 PROJECT: 01.07 — Pizza Expo booth',
      '📝 Project Summary',
      '🎯 Objectives',
      '📦 Deliverables',
      '⏰ Deadline',
      '👥 Target Audience',
      '💡 Key Message / Creative Idea',
      '🔗 References &amp; Links',
      '🗂️ Suggested Subtasks',
      '✨ Full Briefing Text',
    ]);
  });

  it('fills the sections from the brief and escapes what people typed', () => {
    expect(html).toContain('<ol><li>Bring &lt;new&gt; buyers to the booth</li></ol>');
    expect(html).toContain('<p>Foodservice buyers</p>');
    expect(html).toContain('<p>Line one<br>Line two</p>');
    expect(html).toContain('La Costeña');
    expect(html).toContain('ana@vilore.com');
    expect(html).toContain('<b>Owner:</b> Ana Ruiz (ana@vilore.com)</p>');
    expect(html).toContain('Ana Ruiz (ana@vilore.com), nabor@vilore.com');
    expect(html).toContain('Tue, Dec 1, 2026 · Tue, Dec 8, 2026');
    expect(html).toContain('<li>Pizza Expo booth – Kickoff</li>');
  });

  it('draws the template: a line above each of the nine sections, text and no tables', () => {
    expect(html.match(/<hr>/g)).toHaveLength(9);
    expect(html).not.toContain('<table');
  });

  it('numbers the objectives, one per line the requester wrote', () => {
    const many = buildBrief(
      type,
      'new',
      { values: { ...data.values, objective: '1. Sell more\n- Meet buyers\n\nShow the new line' } },
      'ana@vilore.com',
      [],
      [],
    );
    expect(briefDocHtml({ project, brief: many, subtasks: [] })).toContain(
      '<ol><li>Sell more</li><li>Meet buyers</li><li>Show the new line</li></ol>',
    );
  });

  it('says why there are no subtasks when the work has its own process', () => {
    const doc = briefDocHtml({ project, brief, subtasks: [], subtasksNote: 'Decided later' });
    expect(doc).toContain('<p>Decided later</p>');
    expect(doc).not.toContain('<ul>');
  });
});
