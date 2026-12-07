import { describe, expect, it } from 'vitest';

import {
  brandCodeFromItemName,
  classifyPastWork,
  pastProjectLine,
  pastWorkBrief,
  pastWorkFactsLine,
  pastWorkTitle,
} from './past-work';

describe('classifyPastWork', () => {
  it('reads their hand-typed categories', () => {
    expect(classifyPastWork('SalesSheet', 'x')).toBe('sell');
    expect(classifyPastWork('Sales Sheet (Graphic Design)', 'x')).toBe('sell');
    expect(classifyPastWork('Sell Sheet / Spec Sheet', 'x')).toBe('sell');
    expect(classifyPastWork('Social Media Content', 'x')).toBe('social');
    expect(classifyPastWork('Presentation/Deck', 'x')).toBe('deck');
  });
  it('falls back to the item name', () => {
    expect(classifyPastWork(null, '01-.250 – LC – New jar labels')).toBe('pack');
    expect(classifyPastWork('/', 'Something else')).toBeNull();
  });
});

describe('item names', () => {
  it('takes the brand code and the plain title', () => {
    expect(brandCodeFromItemName('01-.255 –  LC – La Costeña Corporate')).toBe('01');
    expect(brandCodeFromItemName('15-.11 – TL – Amazon A+')).toBe('15');
    expect(brandCodeFromItemName('REVIEW - Social')).toBeNull();
    expect(pastWorkTitle('01-.248 –  LC – New Holiday Peppers Campaign')).toBe(
      'New Holiday Peppers Campaign',
    );
    expect(pastWorkTitle('REVIEW - Social')).toBe('REVIEW - Social');
  });
});

describe('briefs of past projects', () => {
  const brief =
    'Vilore WeROne Conference – Recap Video\n\nObjective:\n----------\nCreate a short recap video for LinkedIn.\nMaximum duration: 45 seconds';

  it('takes the first real update and the subitems that name deliverables', () => {
    const text = pastWorkBrief(
      [
        { text: 'ok' },
        { text: brief },
        {
          text: 'Follow-up: the script was shared on Nov 25 and reviewed by the team in the weekly sync.',
        },
      ],
      ['Recap – One vertical video (9:16)', 'Recap – Copy', 'Recap – Design', 'Review'],
    );
    expect(text).toContain('Create a short recap video for LinkedIn.');
    expect(text).not.toContain('----------');
    expect(text).not.toContain('Follow-up');
    expect(text).toMatch(/\nSubitems: One vertical video \(9:16\)$/);
  });

  it('is null when the item has no update and only the usual steps', () => {
    expect(pastWorkBrief([], ['Copy', 'Design', 'Review', 'Deployment'])).toBeNull();
    expect(pastWorkBrief([{ text: 'thanks!' }], [])).toBeNull();
  });

  it('decides the type when the category and the name say nothing', () => {
    expect(classifyPastWork(null, '00 83 - WeROne', brief)).toBe('video');
    expect(classifyPastWork(null, '00 83 - WeROne')).toBeNull();
    // The name still wins over the brief.
    expect(classifyPastWork(null, 'Foodservice sell sheet', brief)).toBe('sell');
  });

  it('writes one line for the chat, with the subitems kept after a long brief', () => {
    const line = pastProjectLine({
      name: '01-.283 – LC – Campaign Recap Video',
      brandLabel: 'La Costeña',
      date: '2026-11-20',
      draftDue: '2026-12-13',
      finalDeadline: null,
      brief: `${'Objective and audience. '.repeat(60)}\nSubitems: One vertical video (9:16)`,
    });
    expect(line).toMatch(
      /^2026-11 · La Costeña · Campaign Recap Video \(first draft 2026-12-13\)\. Brief: Objective/,
    );
    expect(line).toMatch(/… \/ Subitems: One vertical video \(9:16\)$/);
    expect(line.length).toBeLessThan(1000);
    expect(
      pastProjectLine({
        name: 'Banner',
        brandLabel: null,
        date: null,
        draftDue: null,
        finalDeadline: null,
        brief: null,
      }),
    ).toBe('Banner. No brief on the board.');
    expect(
      pastProjectLine({
        name: 'Banner',
        brandLabel: null,
        date: null,
        draftDue: null,
        finalDeadline: null,
        brief: null,
        url: 'https://drive.example/b',
      }),
    ).toBe('Banner. No brief on the board. Files: https://drive.example/b');
  });
});

describe('pastWorkFactsLine', () => {
  const none = {
    pieces: [],
    formats: [],
    lengths: [],
    channels: [],
    fileTypes: [],
    languages: [],
    other: null,
  };
  it('writes the specs as one short line, and nothing when the brief gave none', () => {
    expect(
      pastWorkFactsLine({
        ...none,
        pieces: ['2 videos'],
        formats: ['16:9', '9:16', '16:9', ' '],
        lengths: [':15'],
        other: 'subtitles',
      }),
    ).toBe('made 2 videos; formats 16:9, 9:16; lengths :15; subtitles');
    expect(pastWorkFactsLine(none)).toBeNull();
    expect(pastWorkFactsLine(null)).toBeNull();
  });
  it('puts the specs before the brief in the line for the chat', () => {
    const line = pastProjectLine({
      name: '01-.283 – LC – Recap Video',
      brandLabel: 'La Costeña',
      date: '2026-11-20',
      draftDue: null,
      finalDeadline: null,
      brief: 'Create a recap video.',
      facts: 'made 1 video; formats 16:9, 9:16',
    });
    expect(line).toBe(
      '2026-11 · La Costeña · Recap Video. Specs: made 1 video; formats 16:9, 9:16. Brief: Create a recap video.',
    );
  });
});
