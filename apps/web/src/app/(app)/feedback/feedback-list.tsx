'use client';

import { Video } from 'lucide-react';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';

import {
  FEEDBACK_STATUS_LABEL,
  formatBytes,
  type FeedbackRow,
  type FeedbackStatus,
} from '@/lib/feedback';
import { cn } from '@/lib/utils';

import { setFeedbackStatus } from './actions';

const STATUS_CHIP: Record<FeedbackStatus, string> = {
  new: 'bg-accent text-accent-foreground',
  in_progress: 'bg-[#fff4e5] text-[#8a4b00] dark:bg-[#3a2a12] dark:text-[#ffb35c]',
  done: 'bg-muted text-muted-foreground',
};
const NEXT_STATUS: Record<FeedbackStatus, FeedbackStatus> = {
  new: 'in_progress',
  in_progress: 'done',
  done: 'new',
};
const NEXT_LABEL: Record<FeedbackStatus, string> = {
  new: 'Start',
  in_progress: 'Mark done',
  done: 'Reopen',
};

const empty =
  'mt-8 rounded-3xl border border-dashed border-border px-4 py-12 text-center text-[15px] text-muted-foreground';

export function FeedbackList({ rows }: { rows: FeedbackRow[] }) {
  const [showDone, setShowDone] = useState(false);
  const visible = showDone ? rows : rows.filter((r) => r.status !== 'done');

  if (!rows.length) return <p className={empty}>No feedback yet.</p>;

  return (
    <div className="mt-8 space-y-4">
      <label className="flex w-fit items-center gap-2 text-[15px] text-muted-foreground">
        <input
          type="checkbox"
          checked={showDone}
          onChange={(e) => setShowDone(e.target.checked)}
          className="size-4 accent-primary"
        />
        Show resolved
      </label>
      <ul className="space-y-3">
        {visible.map((row) => (
          <FeedbackCard key={row.id} row={row} />
        ))}
      </ul>
      {!visible.length && <p className={empty}>Nothing open: everything is resolved.</p>}
    </div>
  );
}

function FeedbackCard({ row }: { row: FeedbackRow }) {
  const [pending, start] = useTransition();
  const meta = [
    row.context.role,
    row.context.viewport,
    row.context.theme,
    row.context.deployment ? `build ${row.context.deployment}` : null,
  ].filter(Boolean);

  function advance() {
    start(async () => {
      const res = await setFeedbackStatus(row.id, NEXT_STATUS[row.status]);
      if (!res.ok) toast.error(res.error);
    });
  }

  return (
    <li className="rounded-3xl bg-card p-5 shadow-(--shadow-card)">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[15px] font-semibold">
            {row.name}{' '}
            <a
              href={`mailto:${row.email}`}
              className="font-normal text-muted-foreground hover:text-primary"
            >
              {row.email}
            </a>
          </p>
          <p className="mt-0.5 text-[13px] text-muted-foreground">
            {new Date(row.createdAt).toLocaleString('en-US', {
              dateStyle: 'medium',
              timeStyle: 'short',
            })}
            {row.pageUrl && (
              <>
                {' · '}
                <a
                  href={row.pageUrl}
                  className="text-primary hover:underline"
                  target="_blank"
                  rel="noreferrer"
                >
                  {row.pagePath || row.pageUrl}
                  {row.context.section ? `#${row.context.section}` : ''}
                </a>
              </>
            )}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span
            className={cn(
              'rounded-full px-2.5 py-0.5 text-[12px] font-medium',
              STATUS_CHIP[row.status],
            )}
          >
            {FEEDBACK_STATUS_LABEL[row.status]}
          </span>
          <button
            type="button"
            onClick={advance}
            disabled={pending}
            className="h-8 rounded-full border border-input px-3 text-[13px] font-medium transition-colors hover:border-foreground/30 disabled:opacity-50"
          >
            {pending ? 'Saving…' : NEXT_LABEL[row.status]}
          </button>
        </div>
      </div>

      <p className="mt-3 text-[15px] leading-relaxed whitespace-pre-wrap">{row.message}</p>

      {row.attachments.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2">
          {row.attachments.map((a) => {
            const label = `${a.filename} · ${formatBytes(a.size)}`;
            return a.kind === 'image' ? (
              <li key={a.fileId}>
                <a
                  href={`/feedback/files/${a.fileId}`}
                  target="_blank"
                  rel="noreferrer"
                  title={label}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`/feedback/files/${a.fileId}`}
                    alt={a.filename}
                    loading="lazy"
                    className="size-24 rounded-xl border border-border object-cover transition-opacity hover:opacity-90"
                  />
                </a>
              </li>
            ) : (
              <li key={a.fileId}>
                {/* Videos are large: they open on Google Drive (needs access to the folder). */}
                <a
                  href={`https://drive.google.com/file/d/${a.fileId}/view`}
                  target="_blank"
                  rel="noreferrer"
                  title={label}
                  className="flex size-24 flex-col items-center justify-center gap-1 rounded-xl border border-border px-2 text-center text-[11px] text-muted-foreground transition-colors hover:border-foreground/30"
                >
                  <Video className="size-5" aria-hidden />
                  <span className="line-clamp-2 break-all">{a.filename}</span>
                </a>
              </li>
            );
          })}
        </ul>
      )}

      <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-muted-foreground/80">
        {meta.join(' · ')}
        {row.emailError && (
          <span className="font-medium text-destructive">· mail not sent: {row.emailError}</span>
        )}
        {row.context.userAgent && (
          <span className="block w-full truncate" title={row.context.userAgent}>
            {row.context.userAgent}
          </span>
        )}
      </p>
    </li>
  );
}
