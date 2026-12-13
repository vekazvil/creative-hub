import {
  CARD_FLAG_LABEL,
  cardFlag,
  cardStatus,
  CUSTOM_TYPE_ID,
  renamedOnBoard,
  type CardRow,
  type RequestStatus,
} from '@creative-hub/core';

import { cn } from '@/lib/utils';

import { listType } from './request-card';

/*
 * How a request reads in the lists of the new design (Home, My requests): its name, its type
 * code, and its status as a word and a colour. One place, so a list row, a calendar entry and a
 * timeline bar always agree.
 */

/** The colour a status has everywhere. */
export type StatusTone = 'draft' | 'sent' | 'progress' | 'waiting' | 'needs' | 'alert' | 'done';

const OWN_STATUS: Record<RequestStatus, { label: string; tone: StatusTone }> = {
  draft: { label: 'Draft', tone: 'draft' },
  submitted: { label: 'Sent', tone: 'sent' },
  pending_approval: { label: 'Waiting for approval', tone: 'waiting' },
  approved: { label: 'Approved', tone: 'sent' },
  rejected: { label: 'Not approved', tone: 'alert' },
  creating: { label: 'Setting up', tone: 'sent' },
  created: { label: 'In progress', tone: 'progress' },
  failed: { label: 'Needs attention', tone: 'alert' },
  cancelled: { label: 'Cancelled', tone: 'draft' },
};

/**
 * The status in words and colour. When the team waits on the requester, that is what it says.
 * Otherwise the status as on the team's board once they have set one, else our own.
 */
export function statusOf(r: CardRow): { label: string; tone: StatusTone } {
  const flag = cardFlag(r);
  if (flag) return { label: CARD_FLAG_LABEL[flag], tone: 'needs' };
  const status = cardStatus(r);
  if (status.from === 'own') return OWN_STATUS[status.status];
  return {
    label: status.label,
    tone: r.teamPhase === 'delivered' ? 'done' : r.teamPhase === 'cancelled' ? 'draft' : 'progress',
  };
}

/** A status as a pill in a row. */
const PILL: Record<StatusTone, string> = {
  draft: 'bg-field text-subtle',
  sent: 'bg-periwinkle text-ink',
  progress: 'bg-peach text-ink',
  waiting: 'bg-rose text-white',
  needs: 'bg-tangerine text-ink',
  alert: 'bg-alert text-white',
  done: 'bg-pine text-white',
};

/** A status as a filled block: a calendar entry or a timeline bar. */
export const TONE_BLOCK: Record<StatusTone, string> = {
  draft: 'border border-line bg-hairline text-ink',
  sent: 'bg-periwinkle text-ink',
  progress: 'bg-peach text-ink',
  waiting: 'bg-rose text-white',
  needs: 'bg-tangerine text-ink',
  alert: 'bg-alert text-white',
  done: 'bg-pine text-white',
};

/** The colours a reader meets most, named under the calendar and the timeline. */
export const TONE_LEGEND: { tone: StatusTone; label: string }[] = [
  { tone: 'draft', label: 'Draft' },
  { tone: 'sent', label: 'Sent' },
  { tone: 'progress', label: 'In progress' },
  { tone: 'waiting', label: 'Waiting for approval' },
  { tone: 'needs', label: 'Needs you' },
  { tone: 'alert', label: 'Not approved' },
];

export function StatusPill({ request, className }: { request: CardRow; className?: string }) {
  const { label, tone } = statusOf(request);
  return (
    <span
      className={cn(
        'inline-flex h-[25px] max-w-full items-center gap-1.5 rounded-full px-[11px] text-xs font-medium',
        PILL[tone],
        className,
      )}
    >
      <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-current" />
      <span className="truncate">{label}</span>
    </span>
  );
}

/** What colour means what, as a row of small squares with their names. */
export function ToneLegend({ className }: { className?: string }) {
  return (
    <ul className={cn('flex flex-wrap items-center gap-x-4 gap-y-1.5', className)}>
      {TONE_LEGEND.map((l) => (
        <li key={l.tone} className="flex items-center gap-[7px] text-xs text-subtle">
          <span aria-hidden className={cn('size-2.5 rounded-[3px]', TONE_BLOCK[l.tone])} />
          {l.label}
        </li>
      ))}
    </ul>
  );
}

/**
 * The name a request goes by: the team's name for it once they renamed it on their board, its
 * own title, or a stand-in while it has none (`untitled`, shown quieter).
 */
export function requestName(r: {
  title: string | null;
  workType: string;
  teamItemName?: string | null;
}): { name: string; untitled: boolean; typeName: string; code: string } {
  const type = listType(r.workType);
  const typeName = type?.name ?? r.workType;
  const name =
    renamedOnBoard(r.teamItemName, r.title) ||
    r.title ||
    (r.workType === CUSTOM_TYPE_ID ? 'Untitled AI form' : `New ${typeName.toLowerCase()}`);
  return { name, untitled: !r.title, typeName, code: type?.code ?? '' };
}
