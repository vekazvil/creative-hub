'use client';

import type { BriefSection } from '@creative-hub/core';
import { Check, ChevronDown, Clock, X } from 'lucide-react';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

import { decideUrgentRequest } from './actions';

export function ApprovalCard({
  request: r,
  allowed,
}: {
  request: {
    id: string;
    title: string;
    meta: string;
    requester: string;
    sent: string | null;
    deadline: string | null;
    firstDraft: string | null;
    workingDays: number | null;
    brief: BriefSection[];
  };
  allowed: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [comment, setComment] = useState('');
  const [pending, start] = useTransition();

  const decide = (decision: 'approved' | 'rejected') =>
    start(async () => {
      const res = await decideUrgentRequest({ requestId: r.id, decision, comment });
      if (!res.ok) toast.error(res.error);
      else
        toast.success(
          decision === 'approved'
            ? 'Approved: it goes to the creative team.'
            : 'Not approved. The requester sees your comment.',
        );
    });

  return (
    <article className="rounded-3xl bg-card p-6 shadow-(--shadow-card)">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            {r.meta}
          </div>
          <h2 className="mt-0.5 text-[19px] font-semibold">{r.title}</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            From {r.requester}
            {r.sent && ` · sent ${r.sent}`}
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#fff1df] px-2.5 py-1 text-xs font-medium text-[#8a4b00] dark:bg-[#3a2a12] dark:text-[#ffb35c]">
          <Clock className="size-3.5" aria-hidden />
          {r.workingDays !== null
            ? `${r.workingDays} working ${r.workingDays === 1 ? 'day' : 'days'} left`
            : 'Urgent'}
        </span>
      </div>

      <dl className="mt-4 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-muted-foreground">First draft</dt>
          <dd>{r.firstDraft ?? '—'}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Final files</dt>
          <dd>{r.deadline ?? '—'}</dd>
        </div>
      </dl>

      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
      >
        {open ? 'Hide the brief' : 'Read the brief'}
        <ChevronDown className={cn('size-4 transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="mt-3 space-y-4 rounded-2xl border border-border p-4">
          {r.brief.map((s) => (
            <section key={s.code}>
              <h3 className="text-sm font-semibold">
                {s.code}. {s.title}
              </h3>
              <dl className="mt-1 space-y-1 text-sm">
                {s.rows.map((row) => (
                  <div key={row.label} className="grid gap-1 sm:grid-cols-[180px_1fr] sm:gap-4">
                    <dt className="text-muted-foreground">{row.label}</dt>
                    <dd className="whitespace-pre-wrap">{row.value || '—'}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      )}

      {allowed && (
        <div className="mt-5 border-t border-border pt-4">
          {rejecting ? (
            <div className="space-y-2">
              <label htmlFor={`reject-${r.id}`} className="text-sm font-medium">
                Why not? The requester sees this.
              </label>
              <textarea
                id={`reject-${r.id}`}
                rows={2}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                autoFocus
                placeholder="e.g. Not possible by Friday. Can we move final files to Dec 9?"
                className="block w-full resize-y rounded-xl border border-input bg-background px-4 py-2.5 text-[15px] outline-none focus-visible:border-primary focus-visible:ring-4 focus-visible:ring-primary/15"
              />
              <div className="flex gap-2">
                <Button
                  variant="destructive"
                  loading={pending}
                  disabled={!comment.trim()}
                  onClick={() => decide('rejected')}
                >
                  Don’t approve
                </Button>
                <Button variant="ghost" onClick={() => setRejecting(false)} disabled={pending}>
                  Cancel
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button loading={pending} onClick={() => decide('approved')}>
                {!pending && <Check aria-hidden />}
                Approve
              </Button>
              <Button variant="secondary" onClick={() => setRejecting(true)} disabled={pending}>
                <X aria-hidden />
                Don’t approve
              </Button>
            </div>
          )}
        </div>
      )}
    </article>
  );
}
