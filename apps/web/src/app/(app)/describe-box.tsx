'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';

import { HubIcon } from '@/components/app/hub-icon';
import { appendSpoken, VoiceButton } from '@/components/request/voice-button';

import { routeDescription } from './requests/actions';

/** Ways to start, one tap each: the words go in as if typed and are sent. */
const SUGGESTIONS = ['Where’s my sell sheet?', 'Update a label', 'I’m not sure yet'];

/** "Not sure where to start?" — describe it and we take you to the right place. */
export function DescribeBox() {
  const [text, setText] = useState('');
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  function send(words: string) {
    if (!words.trim() || pending) return;
    setError(undefined);
    start(async () => {
      const res = await routeDescription(words);
      if (res && !res.ok) setError(res.error);
    });
  }

  return (
    <section
      aria-labelledby="describe-title"
      className="flex min-h-[340px] flex-col rounded-[18px] border border-hairline bg-white p-7"
      style={{
        // The warm light in the top right corner of the card, as in the design.
        backgroundImage:
          'radial-gradient(520px 144px at 100% -19px, rgb(255 201 143 / 0.55) 0%, rgb(171 187 241 / 0.276) 42%, rgb(163 186 250 / 0.25) 61%, rgb(255 255 255 / 0) 100%)',
      }}
    >
      <p className="flex items-center gap-2 text-[13px] leading-4 font-medium text-subtle">
        <HubIcon name="spark" box={15} className="text-tangerine" />
        Ask Creative Hub
      </p>
      <h2
        id="describe-title"
        className="mt-2 text-[28px] leading-[1.1] font-light tracking-[-0.035em] text-foreground sm:text-[34px]"
      >
        Not sure where to start?
      </h2>
      <p className="mt-2 max-w-[460px] text-sm leading-[1.45] text-subtle">
        Tell us in your own words. We’ll open the right form, find your request, or help you in a
        chat.
      </p>

      <form
        className="mt-auto pt-8"
        onSubmit={(e) => {
          e.preventDefault();
          send(text);
        }}
      >
        <div className="flex h-[58px] items-center gap-1 rounded-full border border-line bg-field pr-1.5 pl-[18px] transition-shadow focus-within:ring-4 focus-within:ring-ink/10">
          <label htmlFor="describe" className="sr-only">
            Describe what you need
          </label>
          <input
            id="describe"
            type="text"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setError(undefined);
            }}
            autoComplete="off"
            placeholder="e.g. We’re at Pizza Expo in March and need something for the booth"
            aria-invalid={!!error || undefined}
            aria-describedby={error ? 'describe-error' : undefined}
            className="h-full min-w-0 flex-1 bg-transparent text-[15px] text-foreground outline-none placeholder:text-subtle"
          />
          <VoiceButton
            className="shrink-0"
            onText={(spoken) => {
              setText((t) => appendSpoken(t, spoken));
              setError(undefined);
            }}
          />
          <button
            type="submit"
            disabled={!text.trim() || pending}
            aria-label={pending ? 'Finding the right place' : 'Take me there'}
            className="flex size-11 shrink-0 items-center justify-center rounded-full bg-ink text-white transition-all duration-200 ease-(--ease-apple) outline-none hover:bg-ink/90 focus-visible:ring-4 focus-visible:ring-ink/20 active:scale-95 disabled:cursor-default disabled:active:scale-100"
          >
            {pending ? (
              <span
                aria-hidden
                className="size-4 animate-spin rounded-full border-2 border-white/30 border-t-white motion-reduce:animate-none"
              />
            ) : (
              <HubIcon name="arrow-lg" />
            )}
          </button>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              disabled={pending}
              onClick={() => {
                setText(s);
                send(s);
              }}
              className="h-8 rounded-full border border-line px-3 text-[13px] leading-none text-subtle transition-colors outline-none hover:border-ink/40 hover:text-ink focus-visible:ring-4 focus-visible:ring-ink/15 disabled:cursor-default"
            >
              {s}
            </button>
          ))}
        </div>

        {error && (
          <p id="describe-error" role="alert" className="mt-3 text-sm text-alert">
            {error}{' '}
            <Link href="/requests/new" className="font-medium underline">
              Or pick the type yourself
            </Link>
          </p>
        )}
      </form>
    </section>
  );
}
