import Link from 'next/link';

import { requestName, statusOf, TONE_BLOCK, ToneLegend } from '@/components/request/request-bits';
import { addMonths, isWeekend, monthTitle, monthWeeks } from '@/lib/requests/schedule';
import { cn } from '@/lib/utils';

import { PeriodNav } from './period-nav';
import { dueDay, type ScheduleRow } from './schedule-row';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
/** How many requests without a date are named; the rest are counted. */
const UNDATED_SHOWN = 12;

/**
 * A month of final files dates: each request sits on the day its final files are due, in the
 * colour of its status. Requests without a date are listed underneath.
 */
export function RequestsCalendar({
  rows,
  month,
  today,
  href,
}: {
  rows: ScheduleRow[];
  /** The month shown, "2026-11". */
  month: string;
  today: string;
  /** The address of this view for another month. */
  href: (month: string) => string;
}) {
  const byDay = new Map<string, ScheduleRow[]>();
  const undated: ScheduleRow[] = [];
  for (const r of rows) {
    const due = dueDay(r, today);
    if (!due) undated.push(r);
    else byDay.set(due, [...(byDay.get(due) ?? []), r]);
  }
  const prev = addMonths(month, -1);
  const next = addMonths(month, 1);

  return (
    <section
      aria-label={`Final files due in ${monthTitle(month)}`}
      className="flex flex-col gap-[18px] rounded-[18px] bg-white px-4 pt-6 pb-7 sm:px-7"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <PeriodNav
          title={monthTitle(month)}
          hint="Final files due"
          prev={href(prev)}
          next={href(next)}
          prevLabel={monthTitle(prev)}
          nextLabel={monthTitle(next)}
        />
        <ToneLegend />
      </div>

      <div className="overflow-x-auto">
        <div className="min-w-[720px]">
          <div
            aria-hidden
            className="grid grid-cols-7 gap-1.5 text-[11px] font-semibold tracking-[0.06em] text-subtle uppercase"
          >
            {WEEKDAYS.map((d) => (
              <span key={d}>{d}</span>
            ))}
          </div>
          <div className="mt-[18px] flex flex-col gap-1.5">
            {monthWeeks(month).map((week) => (
              <div key={week[0]} className="grid grid-cols-7 gap-1.5">
                {week.map((iso) => (
                  <Day
                    key={iso}
                    iso={iso}
                    inMonth={iso.startsWith(month)}
                    isToday={iso === today}
                    rows={byDay.get(iso) ?? []}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>

      {undated.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-t border-hairline pt-4">
          <p className="text-[13px] font-medium text-ink">No due date yet · {undated.length}</p>
          {undated.slice(0, UNDATED_SHOWN).map((r) => (
            <Link
              key={r.id}
              href={`/requests/${r.id}`}
              className="max-w-full truncate rounded-full bg-field px-3 py-1.5 text-[13px] leading-4 text-ink transition-colors outline-none hover:bg-hairline focus-visible:ring-4 focus-visible:ring-ink/15"
            >
              {requestName(r).name}
            </Link>
          ))}
          {undated.length > UNDATED_SHOWN && (
            <span className="text-[13px] text-subtle">
              and {undated.length - UNDATED_SHOWN} more
            </span>
          )}
        </div>
      )}
    </section>
  );
}

function Day({
  iso,
  inMonth,
  isToday,
  rows,
}: {
  iso: string;
  inMonth: boolean;
  isToday: boolean;
  rows: ScheduleRow[];
}) {
  return (
    <div
      className={cn(
        'flex min-h-28 min-w-0 flex-col gap-1.5 rounded-xl p-2.5',
        isWeekend(iso) ? 'bg-field' : 'border border-hairline bg-white',
      )}
    >
      <time
        dateTime={iso}
        className={cn(
          'self-start text-[13px] leading-4 font-medium',
          isToday
            ? '-m-1 flex size-6 items-center justify-center rounded-full bg-ink text-white'
            : inMonth
              ? 'text-ink'
              : 'text-faint',
        )}
      >
        {Number(iso.slice(8))}
        {isToday && <span className="sr-only"> (today)</span>}
      </time>
      {rows.map((r) => {
        const { name, code } = requestName(r);
        const { label, tone } = statusOf(r);
        return (
          <Link
            key={r.id}
            href={`/requests/${r.id}`}
            title={`${name} · ${label}`}
            className={cn(
              'flex min-w-0 flex-col gap-0.5 rounded-lg px-2 py-1.5 transition-[filter] outline-none hover:brightness-95 focus-visible:ring-4 focus-visible:ring-ink/20',
              TONE_BLOCK[tone],
            )}
          >
            {code && (
              <span className="text-[10px] leading-3 font-semibold uppercase opacity-80">
                {code}
              </span>
            )}
            <span className="truncate text-xs leading-[15px] font-medium">{name}</span>
            <span className="sr-only">, {label}</span>
          </Link>
        );
      })}
    </div>
  );
}
