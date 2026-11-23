import { describe, expect, it } from 'vitest';

import { TEST_BRANDS } from '../testing/brands';
import { uncheckedAnswers } from './prefill';
import {
  applyRewrites,
  briefFingerprint,
  confirmAnswers,
  normalizeReviewAssist,
  reviewAssistInstructions,
} from './review';
import type { RequestFormData } from './types';
import { getWorkType } from './work-types';

const event = getWorkType('event')!;

const data = (): RequestFormData => ({
  values: {
    title: 'banner expo',
    objective: 'we want people to see the new products at the booth and buy them',
    brand: '01',
  },
  meta: { title: { source: 'notes' } },
});

describe('briefFingerprint', () => {
  it('changes when an answer changes, not otherwise', () => {
    const a = briefFingerprint(event, 'new', data());
    expect(briefFingerprint(event, 'new', data())).toBe(a);
    const changed = data();
    changed.values.title = 'Pizza Expo banner';
    expect(briefFingerprint(event, 'new', changed)).not.toBe(a);
  });
});

describe('reviewAssistInstructions', () => {
  it('lists only answered text fields the agent may reword', () => {
    const text = reviewAssistInstructions({
      type: event,
      mode: 'new',
      data: data(),
      requester: 'Ana',
      brands: TEST_BRANDS,
    });
    expect(text).toContain('- title (Title): "banner expo"');
    expect(text).toContain('- objective');
    expect(text).not.toContain('- brand (');
  });
});

describe('normalizeReviewAssist', () => {
  it('keeps only real, changed rewrites of allowed fields', () => {
    const d = data();
    const a = normalizeReviewAssist(event, 'new', d, {
      summary: ' A booth banner. ',
      rewrites: [
        { fieldId: 'title', text: 'Pizza Expo booth banner' },
        { fieldId: 'title', text: 'Twice' },
        { fieldId: 'brand', text: '02' },
        { fieldId: 'objective', text: d.values.objective as string },
        {
          fieldId: 'objective',
          text: 'We want people to see the new products at the booth, and buy them.',
        },
        { fieldId: 'audience', text: 'Not answered, so not allowed' },
      ],
    });
    expect(a.summary).toBe('A booth banner.');
    expect(a.rewrites).toEqual([{ fieldId: 'title', text: 'Pizza Expo booth banner' }]);
    expect(a.fingerprint).toBe(briefFingerprint(event, 'new', d));
  });
});

describe('applyRewrites', () => {
  it('takes the chosen wording, keeps the original and keeps the summary valid', () => {
    const d = data();
    d.assist = normalizeReviewAssist(event, 'new', d, {
      summary: 'A booth banner.',
      rewrites: [
        { fieldId: 'title', text: 'Pizza Expo booth banner' },
        { fieldId: 'objective', text: 'Show the new products at the booth.' },
      ],
    });
    const next = applyRewrites(event, 'new', d, ['title']);
    expect(next.values.title).toBe('Pizza Expo booth banner');
    expect(next.values.objective).toBe(d.values.objective);
    expect(next.meta?.title).toMatchObject({ original: 'banner expo', checked: true });
    expect(next.assist?.rewrites.map((r) => r.fieldId)).toEqual(['objective']);
    expect(next.assist?.fingerprint).toBe(briefFingerprint(event, 'new', next));
    expect(uncheckedAnswers(next)).toEqual([]);
  });
});

describe('confirmAnswers', () => {
  it('marks filled-in answers as checked', () => {
    expect(uncheckedAnswers(data())).toEqual(['title']);
    expect(uncheckedAnswers(confirmAnswers(data(), ['title']))).toEqual([]);
  });
});
