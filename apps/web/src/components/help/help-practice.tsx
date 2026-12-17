'use client';

import { Check, Copy } from 'lucide-react';
import { useState } from 'react';

import type { HelpScenario } from '@/lib/help/types';
import { cn } from '@/lib/utils';

/**
 * Practice: pick a made-up job and add the four things every good brief has. It shows what a
 * complete brief looks like before anyone writes a real one. Nothing is sent.
 */
export function HelpPractice({
  fields,
  scenarios,
}: {
  fields: string[];
  scenarios: HelpScenario[];
}) {
  const [scenarioIndex, setScenarioIndex] = useState(0);
  // What is ticked, kept per scenario so switching back keeps the work.
  const [added, setAdded] = useState<Record<number, number[]>>({});
  const [copied, setCopied] = useState(false);
  const scenario = scenarios[scenarioIndex]!;
  const selected = added[scenarioIndex] ?? [];
  const complete = selected.length === fields.length;

  function toggle(field: number) {
    setCopied(false);
    setAdded((current) => {
      const now = current[scenarioIndex] ?? [];
      return {
        ...current,
        [scenarioIndex]: now.includes(field) ? now.filter((f) => f !== field) : [...now, field],
      };
    });
  }

  async function copy() {
    const text = [scenario.name, ...fields.map((f, i) => `${f}: ${scenario.values[i]}`)].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="grid gap-5 rounded-[18px] border border-hairline bg-white p-6 sm:p-7 lg:grid-cols-2">
      <div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Choose a scenario">
          {scenarios.map((s, i) => (
            <button
              key={s.name}
              type="button"
              onClick={() => {
                setScenarioIndex(i);
                setCopied(false);
              }}
              aria-pressed={i === scenarioIndex}
              className={cn(
                'h-9 rounded-full px-4 text-sm font-medium transition-colors duration-200 outline-none focus-visible:ring-4 focus-visible:ring-ink/15',
                i === scenarioIndex ? 'bg-ink text-white' : 'bg-field text-subtle hover:text-ink',
              )}
            >
              {s.name}
            </button>
          ))}
        </div>
        <p className="mt-5 text-[21px] leading-[1.3] font-medium tracking-[-0.02em] text-ink">
          {scenario.setup}
        </p>
        <p className="mt-2 text-sm text-subtle">
          What does the creative team need to start? Add each part.
        </p>
        <ul className="mt-4 flex flex-col gap-2">
          {fields.map((field, i) => {
            const on = selected.includes(i);
            return (
              <li key={field}>
                <button
                  type="button"
                  onClick={() => toggle(i)}
                  aria-pressed={on}
                  className={cn(
                    'flex w-full items-center gap-3 rounded-[14px] border px-4 py-3 text-left text-[15px] font-medium transition-colors duration-200 outline-none focus-visible:ring-4 focus-visible:ring-ink/15',
                    on
                      ? 'border-ink bg-ink text-white'
                      : 'border-line bg-white text-ink hover:bg-field',
                  )}
                >
                  <span
                    className={cn(
                      'flex size-5 shrink-0 items-center justify-center rounded-md border',
                      on ? 'border-white bg-white text-ink' : 'border-line',
                    )}
                  >
                    {on && <Check aria-hidden className="size-3.5" strokeWidth={3} />}
                  </span>
                  {field}
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="flex min-h-[320px] flex-col rounded-[14px] bg-field p-5 sm:p-6">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="text-[15px] font-semibold text-ink">Your sample brief</h3>
          <p role="status" className="text-[13px] text-subtle">
            {complete ? 'Brief complete' : `${selected.length} of ${fields.length} parts added`}
          </p>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white">
          <div
            className="h-full rounded-full bg-tangerine transition-[width] duration-500 ease-(--ease-apple)"
            style={{ width: `${(selected.length / fields.length) * 100}%` }}
          />
        </div>
        {selected.length === 0 ? (
          <p className="m-auto max-w-[26ch] text-center text-[15px] leading-[1.5] text-faint">
            Add a part on the left and watch the brief build up.
          </p>
        ) : (
          <dl className="mt-4 flex flex-col gap-3">
            {fields.map((field, i) =>
              selected.includes(i) ? (
                <div
                  key={field}
                  className="animate-in rounded-xl bg-white p-3.5 duration-300 fade-in slide-in-from-bottom-1"
                >
                  <dt className="text-xs font-semibold tracking-[0.04em] text-faint uppercase">
                    {field}
                  </dt>
                  <dd className="mt-1 text-[15px] leading-[1.45] text-ink">{scenario.values[i]}</dd>
                </div>
              ) : null,
            )}
          </dl>
        )}
        <div className="mt-auto flex items-center gap-3 pt-5">
          <button
            type="button"
            onClick={copy}
            disabled={!complete}
            className="inline-flex h-[41px] items-center gap-2 rounded-full bg-ink px-5 text-sm font-medium text-white transition-all outline-none hover:bg-ink/90 focus-visible:ring-4 focus-visible:ring-ink/20 disabled:opacity-35"
          >
            {copied ? (
              <Check aria-hidden className="size-4" />
            ) : (
              <Copy aria-hidden className="size-4" />
            )}
            {copied ? 'Brief copied' : 'Copy brief'}
          </button>
          {complete && !copied && (
            <p className="text-[13px] leading-snug text-subtle">
              This is what a brief the team can start from looks like.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
