'use client';

import { SURVEY_QUESTIONS, SURVEY_SCALE } from '@creative-hub/core';
import { Check } from 'lucide-react';
import { useId, useState, useTransition, type FormEvent } from 'react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

import { submitSurvey } from './actions';

function Scale({
  question,
  value,
  onChange,
}: {
  question: { label: string; low: string; high: string };
  value: number | null;
  onChange: (value: number) => void;
}) {
  const id = useId();
  return (
    <div>
      <p id={id} className="text-[17px] font-medium">
        {question.label}
      </p>
      <div role="radiogroup" aria-labelledby={id} className="mt-3 flex gap-2">
        {SURVEY_SCALE.map((n) => {
          const on = value === n;
          return (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={`${n} of 5`}
              onClick={() => onChange(n)}
              className={cn(
                'h-12 flex-1 rounded-xl border text-[17px] font-medium tabular-nums transition-all duration-200 ease-(--ease-apple) focus-visible:ring-4 focus-visible:ring-ring/25 focus-visible:outline-none active:scale-[0.97]',
                on
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-input bg-background hover:border-foreground/30',
              )}
            >
              {n}
            </button>
          );
        })}
      </div>
      <div className="mt-1.5 flex justify-between text-[13px] text-muted-foreground">
        <span>{question.low}</span>
        <span>{question.high}</span>
      </div>
    </div>
  );
}

export function SurveyForm({ token }: { token: string }) {
  const improveId = useId();
  const [delivered, setDelivered] = useState<number | null>(null);
  const [ease, setEase] = useState<number | null>(null);
  const [improve, setImprove] = useState('');
  const [error, setError] = useState<string>();
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (delivered === null || ease === null) {
      setError('Pick a score for both questions.');
      return;
    }
    setError(undefined);
    start(async () => {
      const res = await submitSurvey(token, { delivered, ease, improve });
      if (res.ok) setDone(true);
      else setError(res.error);
    });
  }

  if (done)
    return (
      <div className="flex flex-col items-center py-6 text-center" role="status">
        <span className="flex size-12 items-center justify-center rounded-full bg-accent text-accent-foreground">
          <Check className="size-6" aria-hidden />
        </span>
        <p className="mt-4 text-[20px] font-semibold">Thank you</p>
        <p className="mt-1 text-[15px] text-muted-foreground">
          Your answers went to the creative team.
        </p>
      </div>
    );

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-8">
      <Scale question={SURVEY_QUESTIONS.delivered} value={delivered} onChange={setDelivered} />
      <Scale question={SURVEY_QUESTIONS.ease} value={ease} onChange={setEase} />
      <div>
        <label htmlFor={improveId} className="text-[17px] font-medium">
          {SURVEY_QUESTIONS.improve.label}
        </label>
        <textarea
          id={improveId}
          value={improve}
          onChange={(e) => setImprove(e.target.value)}
          rows={3}
          maxLength={2000}
          placeholder="Optional"
          className="mt-3 w-full resize-none rounded-xl border border-input bg-background px-4 py-3 text-[16px] leading-relaxed transition-[border-color,box-shadow] duration-200 ease-(--ease-apple) outline-none placeholder:text-muted-foreground/70 focus-visible:border-primary focus-visible:ring-4 focus-visible:ring-primary/15"
        />
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" className="w-full" loading={pending}>
        Send
      </Button>
    </form>
  );
}
