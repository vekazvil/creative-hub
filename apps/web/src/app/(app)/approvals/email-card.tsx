'use client';

import { Mail, Send, X } from 'lucide-react';
import Link from 'next/link';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';

import { decideContactEmail } from './actions';

/**
 * One email the agent drafted for a project's point of contact. The approver reads it, changes
 * the words if needed, and sends or rejects it. Nothing goes out without this.
 */
export function EmailCard({
  email: e,
}: {
  email: {
    id: string;
    requestId: string;
    requestTitle: string;
    toEmail: string;
    toName: string | null;
    subject: string;
    body: string;
    failed: boolean;
  };
}) {
  const [subject, setSubject] = useState(e.subject);
  const [body, setBody] = useState(e.body);
  const [pending, start] = useTransition();
  const [which, setWhich] = useState<'send' | 'reject' | null>(null);

  const decide = (decision: 'send' | 'reject') => {
    setWhich(decision);
    start(async () => {
      const res = await decideContactEmail({ id: e.id, decision, subject, body });
      if (!res.ok) toast.error(res.error);
      else toast.success(decision === 'send' ? `Sent to ${e.toName ?? e.toEmail}` : 'Not sent');
    });
  };

  return (
    <article className="rounded-3xl bg-card p-6 shadow-(--shadow-card)">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            <Mail className="size-3.5" aria-hidden />
            Email to an outside contact
          </div>
          <h3 className="mt-0.5 text-[19px] font-semibold">
            To {e.toName ?? e.toEmail}
            {e.toName && (
              <span className="ml-2 text-[15px] font-normal text-muted-foreground">
                {e.toEmail}
              </span>
            )}
          </h3>
          <p className="mt-0.5 text-sm text-muted-foreground">
            For{' '}
            <Link href={`/requests/${e.requestId}`} className="text-primary hover:underline">
              {e.requestTitle}
            </Link>
            . Written by the assistant: it asks only for what the team still needs to start.
          </p>
        </div>
      </div>
      {e.failed && (
        <p className="mt-3 rounded-2xl bg-destructive/10 px-4 py-2.5 text-sm text-destructive">
          The last try to send this did not go through. You can send it again.
        </p>
      )}
      <div className="mt-5 space-y-3">
        <div>
          <label htmlFor={`subject-${e.id}`} className="text-sm font-medium">
            Subject
          </label>
          <input
            id={`subject-${e.id}`}
            value={subject}
            maxLength={150}
            onChange={(ev) => setSubject(ev.target.value)}
            className="mt-1 h-11 w-full rounded-xl border border-input bg-background px-4 text-[16px] outline-none focus-visible:ring-4 focus-visible:ring-ring/25"
          />
        </div>
        <div>
          <label htmlFor={`body-${e.id}`} className="text-sm font-medium">
            Message
          </label>
          <textarea
            id={`body-${e.id}`}
            value={body}
            rows={Math.min(16, Math.max(6, body.split('\n').length + 1))}
            maxLength={3000}
            onChange={(ev) => setBody(ev.target.value)}
            className="mt-1 w-full rounded-xl border border-input bg-background px-4 py-3 text-[16px] leading-relaxed outline-none focus-visible:ring-4 focus-visible:ring-ring/25"
          />
        </div>
      </div>
      <p className="mt-3 text-sm text-muted-foreground">
        Replies come to your email. The sent email is added to the project’s item on Monday.
      </p>
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <Button
          variant="secondary"
          onClick={() => decide('reject')}
          loading={pending && which === 'reject'}
          disabled={pending}
        >
          <X aria-hidden />
          Don’t send
        </Button>
        <Button
          onClick={() => decide('send')}
          loading={pending && which === 'send'}
          disabled={pending || subject.trim().length < 3 || body.trim().length < 20}
        >
          <Send aria-hidden />
          Approve and send
        </Button>
      </div>
    </article>
  );
}
