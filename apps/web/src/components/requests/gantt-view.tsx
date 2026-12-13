import Link from 'next/link';

import { requestName, statusOf, TONE_BLOCK, ToneLegend } from '@/components/request/request-bits';
import {
  addDays,
  GANTT_DAYS,
  GANTT_WEEKS,
  ganttBar,
  isWeekend,
  shortDay,
} from '@/lib/requests/schedule';
import { cn } from '@/lib/utils';

import { PeriodNav } from './period-nav';
import { dueDay, startDay, type ScheduleRow } from './schedule-row';

const pct = (days: number) => `${(days / GANTT_DAYS) * 100}%`;
/** A bar shorter than this many days has room for the date only. */
const LABEL_FROM_DAYS = 7;

/**
 * Five weeks as a timeline: each request is a bar from the day it was sent (or begun, while a
 * draft) to the day its final files are due, in the colour of its status.
 */
export function RequestsGantt({
  rows,
  from,
  today,
  brandName,
  href,
}: {
  rows: ScheduleRow[];
  /** The Monday the range starts on. */
  from: string;
  today: string;
  brandName: (code: string | null) => string | undefined;
  /** The address of this view for a range starting on another Monday. */
  href: (from: string) => string;
}) {
  const days = Array.from({ length: GANTT_DAYS }, (_, i) => addDays(from, i));
  const last = days[GANTT_DAYS - 1]!;
  const dated = rows.flatMap((r) => {
    const due = dueDay(r, today);
    return due ? [{ r, due, start: startDay(r) }] : [];
  });
  const undated = rows.length - dated.length;
  const bars = dated
    .flatMap((d) => {
      const bar = ganttBar(d.start, d.due, from);
      return bar ? [{ ...d, bar }] : [];
    })
    .sort((a, b) => a.start.localeCompare(b.start) || a.due.localeCompare(b.due));
  const title = `${shortDay(from)} – ${shortDay(last)}`;

  return (
    <section
      aria-label={`Timeline, ${title}`}
      className="flex flex-col gap-3.5 rounded-[18px] bg-white px-4 pt-6 pb-5 sm:px-7"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <PeriodNav
          title={title}
          hint="From sent to final files due"
          prev={href(addDays(from, -GANTT_DAYS))}
          next={href(addDays(from, GANTT_DAYS))}
          prevLabel="Earlier"
          nextLabel="Later"
        />
        <ToneLegend />
      </div>

      <div className="overflow-x-auto">
        <div className="min-w-[900px]">
          <div aria-hidden className="flex items-end gap-4 pb-2">
            <span className="w-[300px] shrink-0 text-[11px] font-semibold tracking-[0.06em] text-subtle uppercase">
              Request
            </span>
            <div className="relative h-9 min-w-0 flex-1">
              {Array.from({ length: GANTT_WEEKS }, (_, w) => (
                <span
                  key={w}
                  className="absolute top-0 text-[11px] leading-[13px] font-semibold tracking-[0.06em] whitespace-nowrap text-subtle uppercase"
                  style={{ left: pct(w * 7) }}
                >
                  {shortDay(days[w * 7]!)}
                </span>
              ))}
              <div
                className="absolute inset-x-0 top-[22px] grid text-center text-[10px] leading-[14px]"
                style={{ gridTemplateColumns: `repeat(${GANTT_DAYS}, minmax(0, 1fr))` }}
              >
                {days.map((iso) => (
                  <span
                    key={iso}
                    className={cn(
                      iso === today
                        ? 'font-semibold text-ink'
                        : isWeekend(iso)
                          ? 'text-line'
                          : 'text-faint',
                    )}
                  >
                    {Number(iso.slice(8))}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {bars.length === 0 ? (
            <p className="border-t border-hairline py-10 text-center text-sm text-subtle">
              Nothing is due or under way in these five weeks.
            </p>
          ) : (
            <ul>
              {bars.map(({ r, bar, due }) => {
                const { name, untitled, code } = requestName(r);
                const { label, tone } = statusOf(r);
                return (
                  <li key={r.id} className="flex items-center gap-4 border-t border-hairline">
                    <Link
                      href={`/requests/${r.id}`}
                      className="group flex w-[300px] shrink-0 items-center gap-3 outline-none focus-visible:bg-field"
                    >
                      <span className="h-8 w-16 shrink-0 truncate rounded-[10px] bg-field px-1 text-center text-[10px] leading-8 font-semibold tracking-[0.04em] text-ink uppercase">
                        {code}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span
                          className={cn(
                            'block truncate text-sm leading-[17px] font-medium group-hover:underline',
                            untitled ? 'text-subtle' : 'text-ink',
                          )}
                        >
                          {name}
                        </span>
                        <span className="mt-0.5 block truncate text-xs leading-[15px] text-subtle">
                          {brandName(r.brandCode) ?? 'No brand yet'}
                        </span>
                      </span>
                    </Link>
                    <div className="relative h-14 min-w-0 flex-1">
                      {Array.from({ length: GANTT_WEEKS }, (_, w) => (
                        <span
                          key={w}
                          aria-hidden
                          className="absolute inset-y-0 bg-field"
                          style={{ left: pct(w * 7 + 5), width: pct(2) }}
                        />
                      ))}
                      <Link
                        href={`/requests/${r.id}`}
                        tabIndex={-1}
                        title={`${name} · ${label} · final files ${shortDay(due)}`}
                        className={cn(
                          'absolute top-3.5 flex h-7 items-center gap-2 overflow-hidden rounded-full px-3 text-xs font-medium whitespace-nowrap transition-[filter] hover:brightness-95',
                          bar.length >= LABEL_FROM_DAYS ? 'justify-between' : 'justify-end',
                          bar.clippedStart && 'rounded-l-none',
                          bar.clippedEnd && 'rounded-r-none',
                          TONE_BLOCK[tone],
                        )}
                        style={{ left: pct(bar.offset), width: pct(bar.length) }}
                      >
                        {bar.length >= LABEL_FROM_DAYS && <span className="truncate">{label}</span>}
                        {!bar.clippedEnd && <span className="opacity-80">{shortDay(due)}</span>}
                      </Link>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      {undated > 0 && (
        <p className="text-[13px] text-subtle">
          No due date yet · {undated} · these show up here once they have a date.
        </p>
      )}
    </section>
  );
}
