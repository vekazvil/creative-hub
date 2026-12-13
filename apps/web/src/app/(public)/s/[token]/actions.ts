'use server';

import { surveyAnswerSchema } from '@creative-hub/core';
import { after } from 'next/server';

import { answerSurvey, postSurveyToMonday } from '@/lib/surveys';

/** The answers to the survey at close. The token in the link is what lets someone answer. */
export async function submitSurvey(token: string, input: unknown) {
  const answer = surveyAnswerSchema.safeParse(input);
  if (!answer.success) return { ok: false as const, error: 'Pick a score for both questions.' };
  const saved = await answerSurvey(String(token), answer.data);
  if (!saved) return { ok: false as const, error: 'This survey was already answered. Thank you.' };
  // The team sees it on the project's Monday item; a failure there never loses the answers.
  after(async () => {
    try {
      await postSurveyToMonday(saved.id);
    } catch (error) {
      console.error('[survey] Monday update failed', error);
    }
  });
  return { ok: true as const };
}
