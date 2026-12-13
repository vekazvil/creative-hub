import {
  formatDate,
  surveyStats,
  surveyStatsByGroup,
  surveyStatsByMonth,
  type SurveyStats,
} from '@creative-hub/core';
import type { Metadata } from 'next';
import Link from 'next/link';

import { requireAdmin } from '@/lib/roles';
import { closeSurveyOn, listSurveys } from '@/lib/surveys';

export const metadata: Metadata = { title: 'Project feedback' };

const score = (n: number | null) => (n === null ? '–' : n.toFixed(1));
const rate = (s: SurveyStats) =>
  s.responseRate === null ? '–' : `${Math.round(s.responseRate * 100)}%`;
const monthName = (month: string) =>
  new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${month}-01T00:00:00Z`),
  );

const th = 'px-4 py-3 text-left text-[13px] font-medium text-muted-foreground';
const td = 'px-4 py-3 text-[15px] tabular-nums';

function StatsTable({
  caption,
  first,
  rows,
}: {
  caption: string;
  first: string;
  rows: (SurveyStats & { name: string })[];
}) {
  return (
    <section className="mt-10">
      <h2 className="text-[20px] font-semibold">{caption}</h2>
      <div className="mt-3 overflow-x-auto rounded-2xl bg-card shadow-(--shadow-card)">
        <table className="w-full min-w-[520px]">
          <thead>
            <tr className="border-b border-border">
              <th scope="col" className={th}>
                {first}
              </th>
              <th scope="col" className={th}>
                Delivered what was needed
              </th>
              <th scope="col" className={th}>
                Easy to work with
              </th>
              <th scope="col" className={th}>
                Answered
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.name} className="border-b border-border last:border-0">
                <th scope="row" className={`${td} text-left font-medium`}>
                  {r.name}
                </th>
                <td className={td}>{score(r.delivered)}</td>
                <td className={td}>{score(r.ease)}</td>
                <td className={td}>
                  {r.answered} of {r.sent} ({rate(r)})
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** What requesters said when their projects closed, rolled up for the team. Admins only. */
export default async function ProjectFeedbackPage() {
  await requireAdmin();
  const rows = await listSurveys();
  const stats = surveyStats(rows);
  const forStats = rows.map((r) => ({ ...r, group: r.typeName }));
  const answered = rows.filter((r) => r.answeredAt);
  const tiles = [
    { label: 'Delivered what was needed', value: score(stats.delivered), unit: 'of 5' },
    { label: 'Easy to work with', value: score(stats.ease), unit: 'of 5' },
    { label: 'Answered', value: rate(stats), unit: `${stats.answered} of ${stats.sent} sent` },
  ];

  return (
    <main className="mx-auto max-w-4xl px-4 pt-10 pb-24 sm:px-6">
      <h1 className="text-[34px] leading-tight font-semibold sm:text-[40px]">Project feedback</h1>
      <p className="mt-2 max-w-2xl text-[17px] text-muted-foreground">
        What requesters answered when their project was delivered: three short questions, sent once
        per project. The answers are also on each project’s Monday item.
      </p>
      {!closeSurveyOn() && (
        <p className="mt-6 rounded-2xl bg-[#fff4e5] px-4 py-3 text-[15px] text-[#8a4b00] dark:bg-[#3a2a12] dark:text-[#ffb35c]">
          The survey is off, so nothing is sent. It is turned on with CLOSE_SURVEY=true.
        </p>
      )}

      {stats.sent === 0 ? (
        <p className="mt-8 rounded-3xl border border-dashed border-border px-4 py-12 text-center text-[15px] text-muted-foreground">
          No survey has been sent yet. The first one goes out when a project is marked delivered on
          the team’s board.
        </p>
      ) : (
        <>
          <dl className="mt-8 grid gap-3 sm:grid-cols-3">
            {tiles.map((t) => (
              <div key={t.label} className="rounded-2xl bg-card p-5 shadow-(--shadow-card)">
                <dt className="text-[13px] font-medium text-muted-foreground">{t.label}</dt>
                <dd className="mt-2 flex items-baseline gap-2">
                  <span className="text-[34px] leading-none font-semibold tabular-nums">
                    {t.value}
                  </span>
                  <span className="text-[13px] text-muted-foreground">{t.unit}</span>
                </dd>
              </div>
            ))}
          </dl>

          <StatsTable
            caption="By month"
            first="Month"
            rows={surveyStatsByMonth(forStats).map((m) => ({ ...m, name: monthName(m.month) }))}
          />
          <StatsTable
            caption="By type of work"
            first="Type"
            rows={surveyStatsByGroup(forStats).map((g) => ({ ...g, name: g.group }))}
          />

          <section className="mt-10">
            <h2 className="text-[20px] font-semibold">Answers</h2>
            {answered.length === 0 ? (
              <p className="mt-3 text-[15px] text-muted-foreground">Nobody has answered yet.</p>
            ) : (
              <ul className="mt-3 space-y-3">
                {answered.map((r) => (
                  <li key={r.id} className="rounded-2xl bg-card p-5 shadow-(--shadow-card)">
                    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                      <Link
                        href={`/requests/${r.requestId}`}
                        className="text-[17px] font-medium hover:underline"
                      >
                        {r.title}
                      </Link>
                      <span className="text-[13px] text-muted-foreground">
                        {r.typeName} · {r.recipientEmail} · {formatDate(r.answeredAt!.slice(0, 10))}
                      </span>
                    </div>
                    <p className="mt-2 text-[15px] tabular-nums">
                      Delivered what was needed{' '}
                      <span className="font-semibold">{r.delivered}/5</span> · Easy to work with{' '}
                      <span className="font-semibold">{r.ease}/5</span>
                    </p>
                    {r.improve && (
                      <p className="mt-2 text-[15px] whitespace-pre-wrap text-muted-foreground">
                        {r.improve}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </main>
  );
}
