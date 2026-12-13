import Link from 'next/link';
import type { ReactNode } from 'react';

const arrow =
  'flex size-9 shrink-0 items-center justify-center rounded-full border-[1.25px] border-line bg-white text-base text-ink transition-colors outline-none hover:bg-field focus-visible:ring-4 focus-visible:ring-ink/15';

/** The period a calendar or timeline shows, with arrows to the one before and after. */
export function PeriodNav({
  title,
  hint,
  prev,
  next,
  prevLabel,
  nextLabel,
}: {
  title: ReactNode;
  /** What the dates stand for, e.g. "Final files due". */
  hint: string;
  prev: string;
  next: string;
  prevLabel: string;
  nextLabel: string;
}) {
  return (
    <div className="flex items-center gap-3.5">
      <Link href={prev} scroll={false} aria-label={prevLabel} className={arrow}>
        ‹
      </Link>
      <div className="min-w-0">
        <h2 className="text-[28px] leading-[1.2] font-light whitespace-nowrap text-ink">{title}</h2>
        <p className="mt-0.5 text-[13px] leading-4 text-subtle">{hint}</p>
      </div>
      <Link href={next} scroll={false} aria-label={nextLabel} className={arrow}>
        ›
      </Link>
    </div>
  );
}
