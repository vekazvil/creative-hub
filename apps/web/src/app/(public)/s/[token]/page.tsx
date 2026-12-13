import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { getSurvey } from '@/lib/surveys';

import { SurveyForm } from './survey-form';

export const metadata: Metadata = { title: 'How did it go?', robots: { index: false } };

/** The survey at close: three short questions for the requester, opened from the email. */
export default async function SurveyPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const survey = await getSurvey(token);
  if (!survey) notFound();
  return (
    <main className="mx-auto max-w-xl px-4 pt-10 pb-24 sm:px-6 sm:pt-16">
      <div className="rounded-3xl bg-card p-7 shadow-(--shadow-card) sm:p-10">
        <h1 className="text-[28px] leading-tight font-semibold">How did it go?</h1>
        <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">
          <span className="font-medium text-foreground">{survey.title}</span> is delivered. Three
          short questions help the creative team get better.
        </p>
        <div className="mt-8">
          {survey.answeredAt ? (
            <p className="text-[17px]" role="status">
              We already have your answers for this project. Thank you.
            </p>
          ) : (
            <SurveyForm token={token} />
          )}
        </div>
      </div>
    </main>
  );
}
