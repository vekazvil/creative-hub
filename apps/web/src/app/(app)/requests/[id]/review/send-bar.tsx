'use client';

import { Send } from 'lucide-react';
import Link from 'next/link';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';

import { submitRequest } from '../../actions';
import { ConfirmEmailDialog, type Contact } from './confirm-email-dialog';

export interface SendOptions {
  slackChannel: boolean;
}

type SubmitResult =
  | { ok: false; missing: string[]; unchecked?: number; contact?: true; badCode?: true }
  | undefined
  | void;

export function SendBar({
  id,
  missing,
  urgent,
  unchecked = 0,
  pmOpen = 0,
  slack = false,
  submit = submitRequest,
  backHref = `/requests/${id}`,
  requestCode,
}: {
  id: string;
  missing: string[];
  urgent: boolean;
  /** Answers filled in for the requester that they haven't confirmed yet. */
  unchecked?: number;
  /** Required PM questions still open; null while the PM agent is reading the brief. */
  pmOpen?: number | null;
  /** Slack is connected, so the requester can ask for a project channel. */
  slack?: boolean;
  /** Sends the request; returns the empty required questions when it can't. */
  submit?: (
    id: string,
    options: SendOptions,
    contact?: Contact,
    code?: string,
  ) => Promise<SubmitResult>;
  backHref?: string;
  /**
   * Public link: the sender gives their name and email and confirms it with a code before the
   * request is sent. Emails that code.
   */
  requestCode?: (
    id: string,
    contact: Contact,
  ) => Promise<{ ok: true; demoCode?: string } | { ok: false; error: string }>;
}) {
  const [pending, start] = useTransition();
  const [serverMissing, setServerMissing] = useState<string[]>();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [slackChannel, setSlackChannel] = useState(false);
  const options: SendOptions = { slackChannel: slack && slackChannel };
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
      handle(await submit(id, options));
    });
  }

  return (
    <div className="sticky bottom-0 z-30 mx-[calc(50%-50vw)] mt-10 w-screen border-t border-border/60 bg-background/80 backdrop-blur-xl backdrop-saturate-150">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <p className="text-sm text-muted-foreground">
          {left.length > 0
            ? `${left.length} required ${left.length === 1 ? 'question' : 'questions'} left.`
            : pmOpen === null
              ? 'The project manager is reading your brief…'
              : pmOpen > 0
                ? 'Answer the budget question from the project manager, at the top.'
                : unchecked > 0
                  ? `Confirm ${unchecked === 1 ? 'the answer' : `the ${unchecked} answers`} filled in for you, at the top.`
                  : urgent
                    ? 'Under 5 working days: the PM or creative manager approves first.'
                    : 'Everything required is answered.'}
        </p>
        <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2">
          {slack && (
            <label className="flex cursor-pointer items-center gap-2 text-sm select-none">
              <input
                type="checkbox"
                checked={slackChannel}
                onChange={(e) => setSlackChannel(e.target.checked)}
                className="size-4 accent-primary"
              />
              Open a Slack channel
            </label>
          )}
          <Button asChild variant="secondary">
            <Link href={backHref}>Back to details</Link>
          </Button>
          <Button onClick={send} loading={pending} disabled={blocked}>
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
          confirm={async (contact, code) => {
            const res = await submit(id, options, contact, code);
            return handle(res) ? 'bad_code' : 'done';
          }}
        />
      )}
    </div>
  );
}
