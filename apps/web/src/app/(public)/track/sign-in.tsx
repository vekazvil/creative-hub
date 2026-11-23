'use client';

import { ArrowRight, Mail } from 'lucide-react';
import { useState, useTransition } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

import { checkStatusCode, sendStatusCode } from './actions';

export function StatusSignIn({ initialEmail }: { initialEmail: string }) {
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [demoCode, setDemoCode] = useState<string>();
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  const askCode = () =>
    start(async () => {
      setError(undefined);
      const res = await sendStatusCode(email);
      if (!res.ok) return setError(res.error);
      setDemoCode(res.demoCode);
      setStep('code');
    });

  const check = () =>
    start(async () => {
      setError(undefined);
      const res = await checkStatusCode(email, code);
      if (res && !res.ok) setError(res.error);
    });

  return (
    <main className="mx-auto max-w-md px-4 py-16 sm:px-6">
      <div className="rounded-3xl bg-card p-8 shadow-(--shadow-card)">
        <div className="flex size-12 items-center justify-center rounded-full bg-accent text-accent-foreground">
          <Mail className="size-6" aria-hidden />
        </div>
        <h1 className="mt-5 text-[26px] leading-tight font-semibold">Your requests</h1>
        {step === 'email' ? (
          <form
            className="mt-2"
            onSubmit={(e) => {
              e.preventDefault();
              askCode();
            }}
          >
            <p className="text-[15px] text-muted-foreground">
              Enter the email you used when you sent your request. We’ll send you a code to see
              where it is.
            </p>
            <label htmlFor="track-email" className="sr-only">
              Email
            </label>
            <Input
              id="track-email"
              type="email"
              autoComplete="email"
              placeholder="you@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-5"
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'track-error' : undefined}
            />
            {error && (
              <p id="track-error" className="mt-2 text-sm text-destructive">
                {error}
              </p>
            )}
            <Button
              type="submit"
              className="mt-4 w-full"
              loading={pending}
              disabled={!email.trim()}
            >
              Send me a code
              <ArrowRight aria-hidden />
            </Button>
          </form>
        ) : (
          <form
            className="mt-2"
            onSubmit={(e) => {
              e.preventDefault();
              check();
            }}
          >
            <p className="text-[15px] text-muted-foreground">
              If <span className="font-medium text-foreground">{email}</span> has sent us a request,
              a 6-digit code is on its way. It works for 10 minutes.
            </p>
            {demoCode && (
              <p className="mt-3 rounded-xl bg-[#fff1df] px-3 py-2 text-sm text-[#8a4b00] dark:bg-[#3a2a12] dark:text-[#ffb35c]">
                Demo: email isn’t connected yet, so here is your code:{' '}
                <span className="font-semibold tracking-widest">{demoCode}</span>
              </p>
            )}
            <label htmlFor="track-code" className="sr-only">
              Code
            </label>
            <Input
              id="track-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="6-digit code"
              maxLength={7}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="mt-5 text-center text-[20px] tracking-[0.3em]"
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'track-error' : undefined}
            />
            {error && (
              <p id="track-error" className="mt-2 text-sm text-destructive">
                {error}
              </p>
            )}
            <Button
              type="submit"
              className="mt-4 w-full"
              loading={pending}
              disabled={code.replace(/\D/g, '').length !== 6}
            >
              See my requests
            </Button>
            <button
              type="button"
              className="mt-3 w-full text-sm text-muted-foreground hover:text-foreground"
              onClick={() => {
                setStep('email');
                setCode('');
                setError(undefined);
                setDemoCode(undefined);
              }}
            >
              Use another email or send a new code
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
