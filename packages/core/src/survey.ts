import { z } from 'zod';

/*
 * Feedback at close: when a project is delivered, the requester gets a short survey (did we
 * deliver what you needed, how easy was it to work with us, one thing to improve). The answers
 * are kept with the request, written on its Monday item and rolled up for the team.
 *
 * Not the in-app "Feedback" button, which reports problems with Creative Hub itself.
 */

export const SURVEY_SCALE = [1, 2, 3, 4, 5] as const;

export const SURVEY_QUESTIONS = {
  delivered: {
    label: 'Did we deliver what you needed?',
    low: 'Not at all',
    high: 'Exactly',
  },
  ease: {
    label: 'How easy was it to work with us?',
    low: 'Very hard',
    high: 'Very easy',
  },
  improve: {
    label: 'One thing we could do better',
  },
} as const;

const score = z.number().int().min(1).max(5);

export const surveyAnswerSchema = z.object({
  delivered: score,
  ease: score,
  improve: z.string().trim().max(2000).default(''),
});
export type SurveyAnswer = z.infer<typeof surveyAnswerSchema>;

/** The email with the link to the survey. */
export function surveyEmail(p: {
  to: { name: string | null; email: string };
  title: string;
  link: string;
}): { to: string; subject: string; text: string } {
  const hello = `Hi ${p.to.name?.split(/\s+/)[0] || 'there'},`;
  return {
    to: p.to.email,
    subject: `How did it go? ${p.title}`,
    text: `${hello}\n\n${p.title} is delivered. Three short questions help the creative team get better: did we deliver what you needed, how easy was it to work with us, and one thing to improve.\n\nIt takes a minute: ${p.link}\n\nThank you.`,
  };
}

const esc = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The answers as an update on the project's Monday item (Monday takes simple HTML). */
export function surveyUpdateHtml(p: { from: string; answer: SurveyAnswer }): string {
  const { delivered, ease, improve } = p.answer;
  return [
    `<p><strong>Feedback at close</strong> from ${esc(p.from)}</p>`,
    '<ul>',
    `<li>${SURVEY_QUESTIONS.delivered.label} <strong>${delivered}/5</strong></li>`,
    `<li>${SURVEY_QUESTIONS.ease.label} <strong>${ease}/5</strong></li>`,
    ...(improve ? [`<li>${SURVEY_QUESTIONS.improve.label}: ${esc(improve)}</li>`] : []),
    '</ul>',
  ].join('');
}

export interface SurveyRow {
  sentAt: string | null;
  answeredAt: string | null;
  delivered: number | null;
  ease: number | null;
  /** What groups it in the roll-up, e.g. the type of work. */
  group?: string | null;
}

export interface SurveyStats {
  sent: number;
  answered: number;
  /** Share of sent surveys that were answered, 0 to 1; null when none was sent. */
  responseRate: number | null;
  /** Averages over the answered ones, one decimal; null when nobody answered. */
  delivered: number | null;
  ease: number | null;
}

const avg = (xs: number[]) =>
  xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null;

export function surveyStats(rows: readonly SurveyRow[]): SurveyStats {
  const sent = rows.filter((r) => r.sentAt);
  const answered = sent.filter((r) => r.answeredAt);
  return {
    sent: sent.length,
    answered: answered.length,
    responseRate: sent.length ? answered.length / sent.length : null,
    delivered: avg(answered.flatMap((r) => r.delivered ?? [])),
    ease: avg(answered.flatMap((r) => r.ease ?? [])),
  };
}

/** The same numbers per month the survey was sent in ("2026-12"), newest first. */
export function surveyStatsByMonth(
  rows: readonly SurveyRow[],
): (SurveyStats & { month: string })[] {
  const months = new Map<string, SurveyRow[]>();
  for (const r of rows) {
    if (!r.sentAt) continue;
    const month = r.sentAt.slice(0, 7);
    months.set(month, [...(months.get(month) ?? []), r]);
  }
  return [...months]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([month, list]) => ({ month, ...surveyStats(list) }));
}

/** The same numbers per group (type of work), most answered first; groups nobody answered last. */
export function surveyStatsByGroup(
  rows: readonly SurveyRow[],
): (SurveyStats & { group: string })[] {
  const groups = new Map<string, SurveyRow[]>();
  for (const r of rows) {
    if (!r.sentAt) continue;
    const group = r.group?.trim() || 'Other';
    groups.set(group, [...(groups.get(group) ?? []), r]);
  }
  return [...groups]
    .map(([group, list]) => ({ group, ...surveyStats(list) }))
    .sort((a, b) => b.answered - a.answered || b.sent - a.sent || a.group.localeCompare(b.group));
}
