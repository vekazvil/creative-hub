'use client';

import { ArrowRight, KeyRound } from 'lucide-react';
import { useState, useTransition, type FormEvent } from 'react';

import { Field, FormAlert } from '@/components/auth/field';
import { Button } from '@/components/ui/button';

import { sendAccessKey, unlockWithKey } from './actions';

/**
 * Two steps: the email first, then the access key that was emailed to it. The key is only sent
 * to emails on the domains the admins allow.
 */
export function AccessForm({ next }: { next: string }) {
  const [step, setStep] = useState<'email' | 'key'>('email');
  const [email, setEmail] = useState('');
  const [key, setKey] = useState('');
  const [demoKey, setDemoKey] = useState<string>();
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  // Apart, so the spinner shows on the button that was pressed.
  const [sending, startSend] = useTransition();
  const [checking, startCheck] = useTransition();

  const send = (again = false) =>
    startSend(async () => {
      setError(undefined);
      setNotice(undefined);
      const res = await sendAccessKey(email);
      if (!res.ok) return setError(res.error);
      setDemoKey(res.demoCode);
      setKey('');
      setStep('key');
      if (again) setNotice('We sent a new key.');
    });

  function onEmail(e: FormEvent) {
    e.preventDefault();
    if (email.trim()) send();
  }

  function onKey(e: FormEvent) {
    e.preventDefault();
    if (keyOk)
      startCheck(async () => {
        setError(undefined);
        setNotice(undefined);
        const res = await unlockWithKey(email, key, next);
        if (res && !res.ok) setError(res.error);
      });
  }

  const keyOk = key.replace(/\D/g, '').length === 6;

  if (step === 'email')
    return (
      <form onSubmit={onEmail} noValidate className="space-y-5">
        <FormAlert message={error} />
        <Field
          label="Work email"
          type="email"
          name="email"
          autoComplete="email"
          placeholder="you@company.com"
          autoFocus
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            setError(undefined);
          }}
        />
        <Button
          type="submit"
          variant="ink"
          size="xl"
          className="w-full"
          loading={sending}
          disabled={!email.trim()}
        >
          Email me the access key
          {!sending && <ArrowRight aria-hidden />}
        </Button>
      </form>
    );

  return (
    <form onSubmit={onKey} noValidate className="space-y-5">
      <FormAlert message={error} />
      <p className="text-[15px] text-muted-foreground">
        We sent a 6-digit access key to{' '}
        <span className="font-medium text-foreground">{email.trim()}</span>. It works for 10
        minutes.
      </p>
      {notice && <p className="text-sm text-muted-foreground">{notice}</p>}
      {demoKey && (
        <p className="rounded-xl bg-[#fff1df] px-3 py-2 text-sm text-[#8a4b00] dark:bg-[#3a2a12] dark:text-[#ffb35c]">
          Demo: email isn’t connected yet, so here is your key:{' '}
          <span className="font-semibold tracking-widest">{demoKey}</span>
        </p>
      )}
      <Field
        label="Access key"
        name="access-key"
        inputMode="numeric"
        autoComplete="one-time-code"
        placeholder="6-digit key"
        maxLength={7}
        autoFocus
        value={key}
        onChange={(e) => {
          setKey(e.target.value);
          setError(undefined);
        }}
      />
      <Button
        type="submit"
        variant="ink"
        size="xl"
        className="w-full"
        loading={checking}
        disabled={!keyOk || sending}
      >
        {!checking && <KeyRound aria-hidden />}
        Continue
      </Button>
      <div className="flex items-center justify-between text-sm">
        <button
          type="button"
          className="text-subtle hover:text-ink disabled:opacity-50"
          disabled={sending || checking}
          onClick={() => {
            setStep('email');
            setKey('');
            setError(undefined);
            setNotice(undefined);
            setDemoKey(undefined);
          }}
        >
          Use another email
        </button>
        <button
          type="button"
          className="font-medium text-ink underline underline-offset-2 hover:text-ink/70 disabled:opacity-50"
          disabled={sending || checking}
          aria-busy={sending || undefined}
          onClick={() => send(true)}
        >
          {sending ? 'Sending…' : 'Send a new key'}
        </button>
      </div>
    </form>
  );
}
