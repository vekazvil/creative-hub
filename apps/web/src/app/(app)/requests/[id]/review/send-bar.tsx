'use client';

import { Send } from 'lucide-react';
import Link from 'next/link';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';

import { submitRequest } from '../../actions';
import { ConfirmEmailDialog, type Contact } from './confirm-email-dialog';

type SubmitResult =
  | { ok: false; missing: string[]; unchecked?: number; contact?: true; badCode?: true }
  | undefined
  | void;

export function SendBar({
  id,
  missing,
  urgent,
  skipsApproval = false,
  unchecked = 0,
  pmOpen = 0,
  submit = submitRequest,
  backHref = `/requests/${id}`,
  requestCode,
  knownEmail,
}: {
  id: string;
  missing: string[];
  urgent: boolean;
  /** An admin's own request: sent straight to the team, however short the notice. */
  skipsApproval?: boolean;
  /** Answers filled in for the requester that they haven't confirmed yet. */
  unchecked?: number;
  /** Required PM questions still open; null while the PM agent is reading the brief. */
  pmOpen?: number | null;
  /** Sends the request; returns the empty required questions when it can't. */
  submit?: (id: string, contact?: Contact, code?: string) => Promise<SubmitResult>;
  backHref?: string;
  /**
   * Public link: the sender gives their name and email and confirms it with a code before the
   * request is sent. Emails that code.
   */
  requestCode?: (
    id: string,
    contact: Contact,
  ) => Promise<{ ok: true; demoCode?: string; confirmed?: true } | { ok: false; error: string }>;
  /** Public link: the email this browser already confirmed, sent without a new code. */
  knownEmail?: string;
}) {
  const [pending, start] = useTransition();
  const [serverMissing, setServerMissing] = useState<string[]>();
  const [dialogOpen, setDialogOpen] = useState(false);
  const left = serverMissing ?? missing;
  const blocked = left.length > 0 || unchecked > 0 || pmOpen !== 0;

  /** Shows why the server refused; true when it was the code, which the dialog handles. */
  function handle(res: SubmitResult): boolean {
    if (!res || res.ok !== false) return false;
    if (res.badCode) return true;
    if (res.contact) {
      toast.error('Add your name and a valid email to send.');
      return false;
    }
    setDialogOpen(false);
    setServerMissing(res.missing);
    toast.error(
      res.missing.length
        ? `${res.missing.length} required ${res.missing.length === 1 ? 'question is' : 'questions are'} still empty.`
        : 'Confirm the answers that were filled in for you first.',
    );
    return false;
  }

  function send() {
    if (requestCode) {
      setDialogOpen(true);
      return;
    }
    start(async () => {
      handle(await submit(id));
    });
  }

  return (
    <div className="sticky bottom-4 z-30 mt-10">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-[28px] border border-line bg-white/95 py-2.5 pr-2.5 pl-6 shadow-(--shadow-float) backdrop-blur-xl">
        <p className="min-w-0 flex-1 text-sm text-subtle">
          {left.length > 0
            ? `${left.length} required ${left.length === 1 ? 'question' : 'questions'} left.`
            : pmOpen === null
              ? 'The project manager is reading your brief…'
              : pmOpen > 0
                ? 'Answer the budget question from the project manager, at the top.'
                : unchecked > 0
                  ? `Confirm ${unchecked === 1 ? 'the answer' : `the ${unchecked} answers`} filled in for you, at the top.`
                  : urgent && skipsApproval
                    ? 'Under 5 working days. As an admin you send it without approval.'
                    : urgent
                      ? 'Under 5 working days: the PM or creative manager approves first.'
                      : 'Everything required is answered.'}
        </p>
        <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2">
          <Button
            asChild
            variant="secondary"
            className="rounded-full bg-field text-ink shadow-none hover:bg-hairline"
          >
            <Link href={backHref}>Back to details</Link>
          </Button>
          <Button
            onClick={send}
            loading={pending}
            disabled={blocked}
            className="rounded-full bg-ink text-white shadow-none hover:bg-ink/90"
          >
            {!pending && <Send aria-hidden />}
            Send request
          </Button>
        </div>
      </div>
      {requestCode && (
        <ConfirmEmailDialog
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          requestCode={(contact) => requestCode(id, contact)}
          knownEmail={knownEmail}
          confirm={async (contact, code) => {
            const res = await submit(id, contact, code);
            return handle(res) ? 'bad_code' : 'done';
          }}
        />
      )}
    </div>
  );
}
