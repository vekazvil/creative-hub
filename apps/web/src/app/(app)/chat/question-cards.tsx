'use client';

import type { IntakeOption, IntakeQuestion } from '@creative-hub/core';
import { Check, Sparkles } from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const ease = [0.32, 0.72, 0, 1] as const;

/** "16:9" → [16, 9]. */
const ratioOf = (v: string) => {
  const m = /^(\d+):(\d+)$/.exec(v);
  return m ? ([Number(m[1]), Number(m[2])] as const) : null;
};
/** ":15" → 15 seconds. */
const secondsOf = (v: string) => {
  const m = /^:(\d{2})$/.exec(v);
  return m ? Number(m[1]) : null;
};

/**
 * Answers to tap under the chat's question. One tap answers a single-choice question; for
 * several answers the person picks, then sends. Typing in the box below always works too.
 * The drawing follows the options: screen shapes for aspect ratios, bars for lengths.
 */
export function QuestionCards({
  question,
  disabled,
  onAnswer,
}: {
  question: IntakeQuestion;
  disabled: boolean;
  onAnswer: (text: string) => void;
}) {
  const [picked, setPicked] = useState<string[]>([]);
  const { options, multi, usual } = question;
  if (!options.length && !usual) return null;

  const ratios = options.length > 0 && options.every((o) => ratioOf(o.value));
  const lengths = options.filter((o) => secondsOf(o.value) !== null).length >= 2;
  const longest = Math.max(...options.map((o) => secondsOf(o.value) ?? 0), 1);

  function tap(o: IntakeOption) {
    if (disabled) return;
    if (!multi) return onAnswer(o.value);
    setPicked((p) => (p.includes(o.value) ? p.filter((v) => v !== o.value) : [...p, o.value]));
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease, delay: 0.1 }}
      className="mt-4 space-y-3"
    >
      {usual && <UsualBar usual={usual} />}
      {options.length > 0 && (
        <ul
          aria-label={question.label}
          className={cn('flex flex-wrap gap-2', ratios && 'items-stretch')}
        >
          {options.map((o) => {
            const on = picked.includes(o.value);
            const ratio = ratios ? ratioOf(o.value) : null;
            const seconds = lengths ? secondsOf(o.value) : null;
            return (
              <li key={o.value}>
                <button
                  type="button"
                  disabled={disabled}
                  aria-pressed={multi ? on : undefined}
                  onClick={() => tap(o)}
                  className={cn(
                    'group relative flex h-full items-center gap-2.5 rounded-2xl bg-card px-3.5 py-2.5 text-left text-[15px] shadow-[0_0_0_1px_rgb(0_0_0/0.08),0_1px_2px_rgb(0_0_0/0.04)] transition-all duration-200 ease-(--ease-apple) outline-none hover:-translate-y-0.5 hover:shadow-[0_0_0_1px_rgb(0_0_0/0.12),0_6px_16px_-6px_rgb(0_0_0/0.18)] focus-visible:ring-4 focus-visible:ring-ring/25 active:translate-y-0 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 dark:shadow-[0_0_0_1px_rgb(255_255_255/0.12)]',
                    ratio && 'w-[124px] flex-col items-center gap-2 px-3 pt-3 pb-2.5 text-center',
                    on &&
                      'bg-primary/5 shadow-[0_0_0_2px_var(--color-primary)] hover:shadow-[0_0_0_2px_var(--color-primary)]',
                  )}
                >
                  {ratio && <RatioShape w={ratio[0]} h={ratio[1]} on={on} />}
                  {multi && !ratio && (
                    <span
                      aria-hidden
                      className={cn(
                        'flex size-4 shrink-0 items-center justify-center rounded-[5px] border transition-colors',
                        on ? 'border-primary bg-primary text-white' : 'border-foreground/25',
                      )}
                    >
                      {on && <Check className="size-3" strokeWidth={3} />}
                    </span>
                  )}
                  <span className="min-w-0">
                    <span
                      className={cn(
                        'flex items-center gap-1.5 font-medium',
                        // A narrow card: the badge goes under the ratio, not beside it.
                        ratio && 'flex-col gap-1',
                      )}
                    >
                      {o.label}
                      {o.recommended && (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-primary/10 px-1.5 py-px text-[11px] font-medium text-primary">
                          <Sparkles className="size-2.5" aria-hidden />
                          Suggested
                        </span>
                      )}
                    </span>
                    {seconds !== null && (
                      <span
                        aria-hidden
                        className="mt-1.5 block h-1 w-24 overflow-hidden rounded-full bg-foreground/10"
                      >
                        <span
                          className="block h-full rounded-full bg-foreground/45"
                          style={{ width: `${Math.max((seconds / longest) * 100, 6)}%` }}
                        />
                      </span>
                    )}
                    {o.hint && (
                      <span className="mt-0.5 block text-xs leading-snug text-muted-foreground">
                        {o.hint}
                      </span>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {multi && options.length > 0 && (
        <div className="flex items-center gap-3">
          <Button
            size="sm"
            disabled={disabled || picked.length === 0}
            onClick={() =>
              // In the order shown, not the order tapped.
              onAnswer(
                options
                  .filter((o) => picked.includes(o.value))
                  .map((o) => o.value)
                  .join(', '),
              )
            }
          >
            {picked.length
              ? `Use ${picked.length === 1 ? 'this' : `these ${picked.length}`}`
              : 'Pick one or more'}
          </Button>
          <span className="text-xs text-muted-foreground">or write your own answer below</span>
        </div>
      )}
    </motion.div>
  );
}

/** The screen shape of an aspect ratio, drawn to scale inside a 44 px box. */
function RatioShape({ w, h, on }: { w: number; h: number; on: boolean }) {
  const box = 44;
  const width = w >= h ? box : Math.round((box * w) / h);
  const height = h >= w ? box : Math.round((box * h) / w);
  return (
    <span aria-hidden className="flex size-11 items-center justify-center">
      <span
        className={cn(
          'rounded-[5px] border-[1.5px] transition-colors',
          on
            ? 'border-primary bg-primary/15'
            : 'border-foreground/35 bg-foreground/5 group-hover:border-foreground/60',
        )}
        style={{ width, height }}
      />
    </span>
  );
}

/** How long work like this usually takes the team, from their board. */
function UsualBar({ usual }: { usual: NonNullable<IntakeQuestion['usual']> }) {
  const draftPct =
    usual.draftDays !== null ? Math.round((usual.draftDays / usual.finalDays) * 100) : null;
  const days = (n: number) => `${n} working ${n === 1 ? 'day' : 'days'}`;
  return (
    <div className="max-w-md rounded-2xl bg-card px-4 py-3 shadow-[0_0_0_1px_rgb(0_0_0/0.06)] dark:shadow-[0_0_0_1px_rgb(255_255_255/0.1)]">
      <p className="text-xs text-muted-foreground">
        How long {usual.label} work usually takes us, from {usual.samples} past projects
      </p>
      <div className="relative mt-2.5 h-2 rounded-full bg-primary/15" aria-hidden>
        {draftPct !== null && (
          <span
            className="absolute inset-y-0 left-0 rounded-full bg-primary/70"
            style={{ width: `${draftPct}%` }}
          />
        )}
      </div>
      <div className="mt-1.5 flex justify-between text-xs">
        <span className="text-muted-foreground">Request</span>
        {usual.draftDays !== null && (
          <span className="font-medium">First draft · {days(usual.draftDays)}</span>
        )}
        <span className="font-medium">Final files · {days(usual.finalDays)}</span>
      </div>
    </div>
  );
}
