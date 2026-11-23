import { z } from 'zod';

import type { RequestMode } from '../enums';
import type { Approver } from './approvers';
import type { Brand } from './brands';
import { buildBrief } from './brief';
import { PM_SKILLS, pmSkillsFor } from './pm-skills';
import { briefFingerprint } from './review';
import type { PmAnswer, PmQuestion, PmReview, RequestFormData, WorkType } from './types';

/*
 * The project manager agent: when the requester moves from Details to "Check and send", it reads
 * the brief like a creative PM would and asks the few questions the brief still leaves open,
 * budget first. Answers go into the brief. Questions from a blocking skill (budget) must be
 * answered before sending; "Not sure yet" is an answer.
 */

export const MAX_PM_QUESTIONS = 4;
export const NOT_SURE = 'Not sure yet';

export const pmReviewSchema = z.object({
  questions: z
    .array(
      z.object({
        skill: z.string().describe('Id of the skill this question comes from.'),
        question: z.string().describe('One short, concrete question to the requester.'),
        why: z.string().describe('Half a sentence on why the creative team needs it.'),
      }),
    )
    .describe(`At most ${MAX_PM_QUESTIONS}, most important first. Empty when nothing is open.`),
});
export type PmReviewResult = z.infer<typeof pmReviewSchema>;

export function pmInstructions(opts: {
  type: WorkType;
  mode: RequestMode;
  data: RequestFormData;
  requester: string;
  brands: readonly Brand[];
  approvers?: readonly Approver[];
}): string {
  const { type, mode, data, requester, brands, approvers = [] } = opts;
  const sections = buildBrief(type, mode, data, requester, brands, approvers);
  // Empty rows are questions the form itself asks; the agent gets them as a do-not-ask list.
  const brief = sections
    .map((sec) => {
      const rows = sec.rows.filter((r) => r.value);
      return rows.length
        ? `${sec.code}. ${sec.title}\n${rows.map((r) => `- ${r.label}: ${r.value}`).join('\n')}`
        : '';
    })
    .filter(Boolean)
    .join('\n\n');
  const formAsks = sections.flatMap((sec) => sec.rows.filter((r) => !r.value).map((r) => r.label));
  const skills = pmSkillsFor(type, mode, data)
    .map(
      (s) =>
        `- ${s.id} (${s.name}${s.blocking ? ', main criterion' : ''})\n  Check: ${s.check}\n  When to ask: ${s.ask}`,
    )
    .join('\n');
  const answered = data.pm?.answered ?? [];
  return [
    'You are the project manager for the in-house creative team at Vilore Foods (La Costeña USA). A requester is about to send this brief. Before it reaches the team, you ask the few questions a good PM would ask so the team can start without chasing people.',
    '',
    'How to work:',
    '- Go through the skills below. For each, decide from the brief whether something the team needs is still open.',
    '- Ask only about what is open. Never ask for something the brief already answers, and never repeat a question that was already answered.',
    `- At most ${MAX_PM_QUESTIONS} questions, the most important first. Budget is the main criterion: when it is open, it is always the first question.`,
    '- One question per item: short, concrete, easy to answer in a line. Offer examples or options in the question when it helps ("design only, or printing too?").',
    '- If the brief is complete, return no questions.',
    '- Never invent facts, numbers or names. Never answer for the requester.',
    '- Write in English, unless the answers in the brief are written in Spanish. Spanish brand or product names do not count.',
    '- Plain punctuation: no em dashes (—).',
    '',
    'Skills (id, what to check, when to ask):',
    skills,
    '',
    'The brief:',
    brief,
    '',
    'Questions the form already asks (the requester answers them in the form). Never ask about any of these, not even part of one or combined with something else:',
    ...(formAsks.length ? formAsks.map((l) => `- ${l}`) : ['- none']),
    '',
    'Already answered by the requester:',
    ...(answered.length
      ? answered.map((a) => `- [${a.skill}] ${a.question} → ${a.answer}`)
      : ['- nothing yet']),
  ].join('\n');
}

/** Keeps known skills and at most MAX questions, budget first; numbers them for answers. */
export function normalizePmReview(
  type: WorkType,
  mode: RequestMode,
  data: RequestFormData,
  raw: PmReviewResult,
): PmReview {
  const skills = new Map(pmSkillsFor(type, mode, data).map((s) => [s.id, s]));
  const seen = new Set<string>();
  // A skill the requester already answered is settled: the agent never asks it again, even
  // after the brief changes ("Not sure yet" included).
  const settled = new Set((data.pm?.answered ?? []).map((a) => a.skill));
  const questions: PmQuestion[] = [];
  for (const q of raw.questions) {
    const text = q.question.trim();
    const skill = skills.get(q.skill);
    if (!skill || !text || settled.has(skill.id) || seen.has(text.toLowerCase())) continue;
    seen.add(text.toLowerCase());
    questions.push({
      id: `${skill.id}-${questions.length + 1}`,
      skill: skill.id,
      question: text,
      why: q.why.trim(),
      blocking: !!skill.blocking,
    });
  }
  questions.sort((a, b) => Number(b.blocking) - Number(a.blocking));
  return {
    fingerprint: briefFingerprint(type, mode, data),
    questions: questions.slice(0, MAX_PM_QUESTIONS),
    answered: data.pm?.answered ?? [],
  };
}

/** Records answers to open questions; an empty answer leaves the question open. */
export function answerPmQuestions(
  data: RequestFormData,
  answers: Record<string, string>,
): RequestFormData {
  const pm = data.pm;
  if (!pm) return data;
  const answered: PmAnswer[] = [...pm.answered];
  const open: PmQuestion[] = [];
  for (const q of pm.questions) {
    const answer = answers[q.id]?.trim();
    if (answer)
      answered.push({ skill: q.skill, question: q.question, answer: answer.slice(0, 2000) });
    else open.push(q);
  }
  return { ...data, pm: { ...pm, questions: open, answered } };
}

/** Open questions that must be answered before sending. */
export function blockingPmQuestions(data: RequestFormData): PmQuestion[] {
  return (data.pm?.questions ?? []).filter((q) => q.blocking);
}

export function pmSkillName(id: string): string {
  return PM_SKILLS.find((s) => s.id === id)?.name ?? id;
}
