'use client';

import { Check, RotateCcw, X } from 'lucide-react';
import { useState } from 'react';

import type { HelpQuestion } from '@/lib/help/types';
import { cn } from '@/lib/utils';

/**
 * A few questions to check what stuck. One at a time; the answer is explained either way, so a
 * wrong pick teaches as much as a right one. Nothing is recorded.
 */
export function HelpQuiz({ questions }: { questions: HelpQuestion[] }) {
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [right, setRight] = useState(0);
  const done = index >= questions.length;
  const q = questions[index];

  function pick(option: number) {
    if (picked !== null || !q) return;
    setPicked(option);
    if (option === q.answer) setRight((n) => n + 1);
  }

  function restart() {
    setIndex(0);
    setPicked(null);
    setRight(0);
  }

  return (
    <div className="grid overflow-hidden rounded-[18px] border border-hairline bg-white lg:grid-cols-[300px_minmax(0,1fr)]">
      <div className="flex flex-col bg-sky p-7">
        <p className="text-[13px] font-medium text-ink/75">Check yourself</p>
        <p className="mt-auto pt-10 text-[40px] leading-[1.05] font-light tracking-[-0.035em] text-ink">
          {done ? `${right} of ${questions.length}` : `${index + 1} of ${questions.length}`}
        </p>
        <p className="mt-2 text-sm leading-[1.45] text-ink/80">
          {done
            ? 'right. Nothing is recorded: this is only for you.'
            : 'Short questions about real situations. Nothing is recorded.'}
        </p>
        <div className="mt-5 flex gap-1.5" aria-hidden>
          {questions.map((item, i) => (
            <span
              key={item.question}
              className={cn(
                'h-1.5 flex-1 rounded-full transition-colors duration-300',
                i < index || done ? 'bg-ink' : i === index ? 'bg-ink/50' : 'bg-ink/15',
              )}
            />
          ))}
        </div>
      </div>

      <div className="flex min-h-[320px] flex-col p-6 sm:p-7">
        {done || !q ? (
          <div className="m-auto flex max-w-md flex-col items-center text-center">
            <span className="flex size-12 items-center justify-center rounded-[14px] bg-mint text-white">
              <Check aria-hidden className="size-6" strokeWidth={2.5} />
            </span>
            <h3 className="mt-5 text-[26px] leading-[1.15] font-medium tracking-[-0.025em] text-ink">
              {right === questions.length ? 'All right. You know your way.' : 'Done. Good work.'}
            </h3>
            <p className="mt-2 text-[15px] leading-[1.5] text-subtle">
              {right === questions.length
                ? 'You are ready to use Creative Hub for real.'
                : 'The guides above cover the ones you missed. Go through one and try again.'}
            </p>
            <button
              type="button"
              onClick={restart}
              className="mt-5 inline-flex h-[41px] items-center gap-2 rounded-full bg-field px-5 text-sm font-medium text-ink transition-colors outline-none hover:bg-hairline focus-visible:ring-4 focus-visible:ring-ink/15"
            >
              <RotateCcw aria-hidden className="size-4" /> Try again
            </button>
          </div>
        ) : (
          <>
            <h3 className="text-[21px] leading-[1.3] font-medium tracking-[-0.02em] text-ink">
              {q.question}
            </h3>
            <ul className="mt-5 flex flex-col gap-2">
              {q.options.map((option, i) => {
                const answered = picked !== null;
                const correct = i === q.answer;
                const chosen = i === picked;
                return (
                  <li key={option}>
                    <button
                      type="button"
                      onClick={() => pick(i)}
                      disabled={answered}
                      className={cn(
                        'flex w-full items-center gap-3 rounded-[14px] border px-4 py-3 text-left text-[15px] leading-[1.4] transition-colors duration-200 outline-none focus-visible:ring-4 focus-visible:ring-ink/15',
                        !answered && 'border-line bg-white text-ink hover:bg-field',
                        answered && correct && 'border-mint bg-mint/10 text-ink',
                        answered && chosen && !correct && 'border-alert/50 bg-alert/5 text-ink',
                        answered && !chosen && !correct && 'border-hairline bg-white text-faint',
                      )}
                    >
                      <span
                        className={cn(
                          'flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold',
                          !answered && 'bg-field text-subtle',
                          answered && correct && 'bg-mint text-white',
                          answered && chosen && !correct && 'bg-alert text-white',
                          answered && !chosen && !correct && 'bg-field text-faint',
                        )}
                      >
                        {answered && correct ? (
                          <Check aria-hidden className="size-3.5" strokeWidth={3} />
                        ) : answered && chosen ? (
                          <X aria-hidden className="size-3.5" strokeWidth={3} />
                        ) : (
                          String.fromCharCode(65 + i)
                        )}
                      </span>
                      {option}
                    </button>
                  </li>
                );
              })}
            </ul>
            <div aria-live="polite" className="mt-4">
              {picked !== null && (
                <p className="rounded-[14px] bg-field px-4 py-3 text-sm leading-[1.5] text-ink">
                  <span className="font-semibold">
                    {picked === q.answer ? 'Right. ' : 'Not quite. '}
                  </span>
                  {q.why}
                </p>
              )}
            </div>
            <div className="mt-auto flex justify-end pt-5">
              <button
                type="button"
                disabled={picked === null}
                onClick={() => {
                  setIndex(index + 1);
                  setPicked(null);
                }}
                className="inline-flex h-[41px] items-center rounded-full bg-ink px-5 text-sm font-medium text-white transition-all outline-none hover:bg-ink/90 focus-visible:ring-4 focus-visible:ring-ink/20 disabled:opacity-35"
              >
                {index === questions.length - 1 ? 'See my result' : 'Next question'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
