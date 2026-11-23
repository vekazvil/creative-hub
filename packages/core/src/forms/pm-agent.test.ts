import { describe, expect, it } from 'vitest';

import { TEST_BRANDS } from '../testing/brands';
import { buildBrief } from './brief';
import {
  answerPmQuestions,
  blockingPmQuestions,
  MAX_PM_QUESTIONS,
  normalizePmReview,
  pmInstructions,
} from './pm-agent';
import { pmSkillsFor } from './pm-skills';
import type { RequestFormData } from './types';
import { getWorkType } from './work-types';

const event = getWorkType('event')!;
const deck = getWorkType('deck')!;
const data = (): RequestFormData => ({ values: { title: 'Pizza Expo banner', brand: '01' } });

describe('pmSkillsFor', () => {
  it('always has budget first and drops skills that do not apply', () => {
    expect(pmSkillsFor(event, 'new', data())[0]?.id).toBe('budget');
    expect(pmSkillsFor(deck, 'new', data()).map((s) => s.id)).not.toContain('claims');
  });
});

describe('pmInstructions', () => {
  it('lists the skills, the brief and what was already answered', () => {
    const d = data();
    d.pm = {
      fingerprint: 'x',
      questions: [],
      answered: [{ skill: 'budget', question: 'Budget?', answer: '$2,000 design and print' }],
    };
    const text = pmInstructions({
      type: event,
      mode: 'new',
      data: d,
      requester: 'Ana',
      brands: TEST_BRANDS,
    });
    expect(text).toContain('- budget (Budget, main criterion)');
    expect(text).toContain('Pizza Expo banner');
    expect(text).toContain('[budget] Budget? → $2,000 design and print');
  });
});

describe('normalizePmReview', () => {
  it('keeps known skills, drops duplicates, puts budget first and caps the count', () => {
    const r = normalizePmReview(event, 'new', data(), {
      questions: [
        { skill: 'timeline', question: 'When is the expo?', why: 'Print time.' },
        { skill: 'nope', question: 'Unknown skill?', why: '' },
        { skill: 'budget', question: 'Is there a budget for printing?', why: 'Vendor quote.' },
        { skill: 'timeline', question: 'When is the expo?', why: 'Again.' },
        { skill: 'language', question: 'English or bilingual?', why: '' },
        { skill: 'assets', question: 'Which product photos?', why: '' },
        { skill: 'deliverables', question: 'Banner size?', why: '' },
      ],
    });
    expect(r.questions[0]).toMatchObject({ skill: 'budget', blocking: true });
    expect(r.questions).toHaveLength(MAX_PM_QUESTIONS);
    expect(r.questions.filter((q) => q.question === 'When is the expo?')).toHaveLength(1);
    expect(r.questions.map((q) => q.skill)).not.toContain('nope');
  });
});

describe('answerPmQuestions', () => {
  it('moves answered questions into the brief and unblocks sending', () => {
    let d = data();
    d.pm = normalizePmReview(event, 'new', d, {
      questions: [
        { skill: 'budget', question: 'Is there a budget?', why: '' },
        { skill: 'language', question: 'English or bilingual?', why: '' },
      ],
    });
    expect(blockingPmQuestions(d)).toHaveLength(1);
    d = answerPmQuestions(d, { [d.pm!.questions[0]!.id]: 'Not sure yet', other: 'x' });
    expect(blockingPmQuestions(d)).toHaveLength(0);
    expect(d.pm!.questions.map((q) => q.skill)).toEqual(['language']);
    const mgmt = buildBrief(event, 'new', d, 'Ana', TEST_BRANDS).find((s) => s.code === 'E')!;
    expect(mgmt.rows.at(-1)).toEqual({
      label: 'PM · Budget',
      value: 'Is there a budget?\nNot sure yet',
    });
  });

  it('never asks a skill again once it was answered', () => {
    const d = data();
    d.pm = {
      fingerprint: 'old',
      questions: [],
      answered: [{ skill: 'budget', question: 'Budget?', answer: 'Not sure yet' }],
    };
    const r = normalizePmReview(event, 'new', d, {
      questions: [
        { skill: 'budget', question: 'Which budget should we use?', why: '' },
        { skill: 'language', question: 'English or bilingual?', why: '' },
      ],
    });
    expect(r.questions.map((q) => q.skill)).toEqual(['language']);
    expect(r.answered).toHaveLength(1);
  });
});
