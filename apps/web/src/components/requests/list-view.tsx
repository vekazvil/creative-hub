import { cardDates } from '@creative-hub/core';
import Link from 'next/link';

import { HubIcon } from '@/components/app/hub-icon';
import { requestName, StatusPill } from '@/components/request/request-bits';
import type { RequestCardRow } from '@/components/request/request-card';
import { shortDay } from '@/lib/requests/schedule';
import { cn } from '@/lib/utils';

const day = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'America/Chicago',
});

/** Column widths, shared by the heading and the rows. */
const COLS = {
  type: 'hidden w-[84px] shrink-0 sm:block',
  brand: 'hidden w-[140px] shrink-0 md:block',
  final: 'hidden w-[110px] shrink-0 md:block',
  status: 'flex w-auto shrink-0 justify-end md:w-[190px] md:justify-start',
};

/** The requests as a table: type, name, brand, final files date and status. A row opens it. */
export function RequestsList({
  rows,
  brandName,
  today,
}: {
  rows: RequestCardRow[];
  brandName: (code: string | null) => string | undefined;
  /** Today in Texas (YYYY-MM-DD), to mark an overdue date. */
  today: string;
}) {
  return (
    <div className="rounded-[18px] bg-white px-4 pt-2 pb-3 sm:px-7">
      <div
        aria-hidden
        className="hidden items-center gap-4 py-3.5 text-[11px] font-semibold tracking-[0.06em] text-subtle uppercase md:flex"
      >
        <span className={COLS.type}>Type</span>
        <span className="min-w-0 flex-1">Request</span>
        <span className={COLS.brand}>Brand</span>
        <span className={COLS.final}>Final files</span>
        <span className={COLS.status}>Status</span>
        <span className="w-5 shrink-0" />
      </div>
      <ul>
        {rows.map((r) => (
          <li key={r.id} className="border-hairline not-first:border-t md:border-t">
            <Row request={r} brand={brandName(r.brandCode)} today={today} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function Row({
  request: r,
  brand,
  today,
}: {
  request: RequestCardRow;
  brand?: string;
  today: string;
}) {
  const { name, untitled, typeName, code } = requestName(r);
  const sent = r.status !== 'draft' && r.submittedAt;
  const details = [
    typeName,
    r.publicLinkId
      ? `via public link${r.reporterName ? ` for ${r.reporterName}` : r.publicLinkLabel ? ` “${r.publicLinkLabel}”` : ''}`
      : null,
    r.mode === 'update' ? 'update' : null,
    sent ? `sent ${day.format(r.submittedAt!)}` : `edited ${day.format(r.updatedAt)}`,
  ].filter(Boolean);
  const finalFiles = cardDates(r, today).finalFiles;
  return (
    <Link
      href={`/requests/${r.id}`}
      className="group flex items-center gap-4 py-3 outline-none focus-visible:bg-field"
    >
      <span
        className={cn(
          COLS.type,
          'h-10 truncate rounded-xl bg-field px-1.5 text-center text-[10.5px] leading-10 font-semibold tracking-[0.04em] text-ink uppercase',
        )}
      >
        {code}
      </span>
      <span className="min-w-0 flex-1">
        <span
          className={cn(
            'block truncate text-[15px] leading-[18px] font-medium group-hover:underline',
            untitled ? 'text-subtle' : 'text-ink',
          )}
        >
          {name}
        </span>
        <span className="mt-[3px] block truncate text-[13px] leading-4 text-subtle">
          {details.join(' · ')}
        </span>
      </span>
      <span className={cn(COLS.brand, 'truncate text-sm font-medium text-ink')}>
        {brand ?? '–'}
      </span>
      <span
        className={cn(
          COLS.final,
          'text-sm font-medium tabular-nums',
          finalFiles?.late ? 'text-alert' : 'text-ink',
        )}
      >
        {finalFiles ? shortDay(finalFiles.date) : '–'}
        {finalFiles?.late && <span className="sr-only"> (overdue)</span>}
      </span>
      <span className={COLS.status}>
        <StatusPill request={r} />
      </span>
      <HubIcon name="chev-lg" box={18} className="w-5 text-ink" />
    </Link>
  );
}
