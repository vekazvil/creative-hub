'use client';

import { ArrowLeft, Loader2, Mail, Send } from 'lucide-react';
import { useState, useTransition } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export type Contact = { name: string; email: string };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Public link, last step: who is sending (name and email), then the 6-digit code sent to that
 * email. Only a right code sends the request on to the creative team.
 */
export function ConfirmEmailDialog({
  open,
  onOpenChange,
  requestCode,
  confirm,
  knownEmail,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  requestCode: (
    contact: Contact,
  ) => Promise<{ ok: true; demoCode?: string; confirmed?: true } | { ok: false; error: string }>;
  /** Sends the request; 'bad_code' keeps the dialog open to try again. */
  confirm: (contact: Contact, code: string) => Promise<'done' | 'bad_code'>;
  /** The email this browser already confirmed (the access key): prefilled, and sent without a code. */
  knownEmail?: string;
}) {
  const [step, setStep] = useState<'details' | 'code'>('details');
  const [name, setName] = useState('');
  const [email, setEmail] = useState(knownEmail ?? '');
  const [code, setCode] = useState('');
  const [demoCode, setDemoCode] = useState<string>();
  const [error, setError] = useState<string>();
  // Apart, so the spinner shows on the button that was pressed: a new code or the send.
  const [sendingCode, startCode] = useTransition();
  const [sending, startSend] = useTransition();
  const pending = sendingCode || sending;

  const contact = { name: name.trim(), email: email.trim() };
  const detailsOk = contact.name.length > 0 && EMAIL.test(contact.email);
  const confirmedEmail = !!knownEmail && contact.email.toLowerCase() === knownEmail;
  const codeOk = code.replace(/\D/g, '').length === 6;

  const sendCode = () =>
    startCode(async () => {
      setError(undefined);
      const res = await requestCode(contact);
      if (!res.ok) return setError(res.error);
      // Confirmed already: send straight away, there is no code to type.
      if (res.confirmed) {
        const sent = await confirm(contact, '');
        if (sent === 'bad_code') setError('That code isn’t right or has expired. Try again.');
        return;
      }
      setDemoCode(res.demoCode);
      setCode('');
      setStep('code');
    });

  const sendRequest = () =>
    startSend(async () => {
      setError(undefined);
      const res = await confirm(contact, code);
      if (res === 'bad_code') setError('That code isn’t right or has expired. Try again.');
    });

  return (
    <Dialog open={open} onOpenChange={(o) => !pending && onOpenChange(o)}>
      <DialogContent>
        <div className="flex size-12 items-center justify-center rounded-full bg-accent text-accent-foreground">
          <Mail className="size-6" aria-hidden />
        </div>

        {step === 'details' ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (detailsOk) sendCode();
            }}
          >
            <DialogTitle className="mt-5 text-[22px] leading-tight font-semibold">
              Who is sending this?
            </DialogTitle>
            <DialogDescription className="mt-1.5 text-[15px] text-muted-foreground">
              {confirmedEmail
                ? 'Your email is confirmed with your access key, so no code is needed. The creative team uses it to reach you, and you can follow your request with it.'
                : 'We’ll send a code to your email to confirm it. The creative team uses it to reach you, and you can follow your request with it.'}
            </DialogDescription>
            <div className="mt-6 space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="sender-name">Your name</Label>
                <Input
                  id="sender-name"
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  autoFocus
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sender-email">Your email</Label>
                <Input
                  id="sender-email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@company.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  aria-invalid={error ? true : undefined}
                />
              </div>
            </div>
            {error && <p className="mt-3 text-sm text-destructive">{error}</p>}
            <Button type="submit" className="mt-6 w-full" loading={pending} disabled={!detailsOk}>
              {confirmedEmail ? 'Send request' : 'Send me a code'}
            </Button>
          </form>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (codeOk) sendRequest();
            }}
          >
            <DialogTitle className="mt-5 text-[22px] leading-tight font-semibold">
              Check your email
            </DialogTitle>
            <DialogDescription className="mt-1.5 text-[15px] text-muted-foreground">
              We sent a 6-digit code to{' '}
              <span className="font-medium text-foreground">{contact.email}</span>. It works for 10
              minutes.
            </DialogDescription>
            {demoCode && (
              <div className="mt-4 rounded-2xl bg-[#fff1df] px-4 py-3 text-sm text-[#8a4b00] dark:bg-[#3a2a12] dark:text-[#ffb35c]">
                Email isn’t connected yet, so here is your code:
                <div className="mt-1 text-[22px] font-semibold tracking-[0.3em]">{demoCode}</div>
              </div>
            )}
            <Label htmlFor="sender-code" className="sr-only">
              Code from the email
            </Label>
            <Input
              id="sender-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="000000"
              maxLength={7}
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
                setError(undefined);
              }}
              autoFocus
              aria-invalid={error ? true : undefined}
              className="mt-5 h-14 text-center text-[26px] font-semibold tracking-[0.4em] placeholder:tracking-[0.4em]"
            />
            {error && <p className="mt-2 text-sm text-destructive">{error}</p>}
            <Button
              type="submit"
              className="mt-5 w-full"
              loading={sending}
              disabled={!codeOk || sendingCode}
            >
              {!sending && <Send aria-hidden />}
              Confirm and send
            </Button>
            <div className="mt-3 flex items-center justify-between text-sm">
              <button
                type="button"
                className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
                onClick={() => {
                  setStep('details');
                  setError(undefined);
                }}
              >
                <ArrowLeft className="size-3.5" aria-hidden />
                Change email
              </button>
              <button
                type="button"
                className="inline-flex items-center gap-1 text-primary hover:underline disabled:opacity-50"
                disabled={pending}
                aria-busy={sendingCode || undefined}
                onClick={sendCode}
              >
                {sendingCode && <Loader2 className="size-3.5 animate-spin" aria-hidden />}
                Send a new code
              </button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
