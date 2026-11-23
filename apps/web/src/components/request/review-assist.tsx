'use client';

import { NOT_SURE, type PmReview, type ReviewAssist } from '@creative-hub/core';
import { Bot, Check, ClipboardList, PenLine, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { use, useState, useTransition } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';

export interface RewordableAnswer {
  fieldId: string;
  label: string;
  current: string;
}

export interface FilledAnswer {
  fieldId: string;
  label: string;
  value: string;
  source: 'notes' | 'ai';
  sectionId?: string;
}

const card = 'rounded-3xl bg-card p-6 shadow-(--shadow-card) sm:p-8';

/**
 * The agent speaks first on "Check and send": what this request is, in two or three sentences,
 * then clearer wording for the requester's own text answers, which they take or leave.
 */
export function AgentRead({
  assist,
  answers,
  accept,
}: {
  assist: Promise<ReviewAssist | null>;
  answers: RewordableAnswer[];
  accept: (fieldIds: string[]) => Promise<void>;
}) {
  const read = use(assist);
  const [kept, setKept] = useState<string[]>([]);
  const [pending, start] = useTransition();
  if (!read) return null;

  const byId = new Map(answers.map((a) => [a.fieldId, a]));
  const open = read.rewrites.filter((r) => byId.has(r.fieldId) && !kept.includes(r.fieldId));

  const take = (ids: string[]) =>
    start(async () => {
      try {
        await accept(ids);
      } catch {
        toast.error('Couldn’t update the brief. Try again.');
      }
    });

  return (
    <section className={card} aria-labelledby="agent-read">
      <h2 id="agent-read" className="flex items-center gap-2 text-[17px] font-semibold">
        <Bot className="size-5 text-primary" aria-hidden />
        What this request is
      </h2>
      <p className="mt-3 text-[17px] leading-relaxed">{read.summary}</p>

      {open.length > 0 && (
        <div className="mt-6 border-t border-border pt-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="flex items-center gap-2 text-[15px] font-semibold">
              <PenLine className="size-4 text-muted-foreground" aria-hidden />
              Suggested brief
            </h3>
            {open.length > 1 && (
              <Button
                size="sm"
                variant="secondary"
                loading={pending}
                onClick={() => take(open.map((r) => r.fieldId))}
              >
                Use all suggestions
              </Button>
            )}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Same facts, clearer words. Take what helps; your own wording is kept with the brief
            either way.
          </p>
          <ul className="mt-4 space-y-4">
            {open.map((r) => {
              const a = byId.get(r.fieldId)!;
              return (
                <li key={r.fieldId} className="rounded-2xl border border-border p-4">
                  <div className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                    {a.label}
                  </div>
                  <p className="mt-2 text-[15px] whitespace-pre-wrap text-muted-foreground line-through decoration-muted-foreground/40">
                    {a.current}
                  </p>
                  <p className="mt-1 text-[15px] whitespace-pre-wrap">{r.text}</p>
                  <div className="mt-3 flex gap-2">
                    <Button size="sm" loading={pending} onClick={() => take([r.fieldId])}>
                      Use this
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setKept((k) => [...k, r.fieldId])}
                    >
                      Keep mine
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}

export function AgentReadLoading() {
  return (
    <section className={card} aria-busy="true">
      <h2 className="flex items-center gap-2 text-[17px] font-semibold">
        <Bot className="size-5 text-primary" aria-hidden />
        What this request is
      </h2>
      <p className="mt-3 animate-pulse text-[15px] text-muted-foreground">Reading your brief…</p>
    </section>
  );
}

/**
 * Answers the requester didn't type themselves: taken from their notes or suggested. They are
 * listed until the requester says they are right (or changes them), and sending waits for that.
 */
export function FilledForYou({
  answers,
  editHref,
  confirm,
}: {
  answers: FilledAnswer[];
  editHref: string;
  confirm: (fieldIds: string[]) => Promise<void>;
}) {
  const [pending, start] = useTransition();
  if (!answers.length) return null;

  return (
    <section
      className={`${card} border border-[#f0c48a] dark:border-[#6b4a1c]`}
      aria-labelledby="filled-for-you"
    >
      <h2
        id="filled-for-you"
        className="flex items-center gap-2 text-[17px] font-semibold text-[#8a4b00] dark:text-[#ffb35c]"
      >
        <Sparkles className="size-5" aria-hidden />
        {answers.length === 1 ? 'I filled in one answer' : `I filled in ${answers.length} answers`},
        check before you send
      </h2>
      <dl className="mt-4 divide-y divide-border">
        {answers.map((a) => (
          <div key={a.fieldId} className="grid gap-1 py-3 sm:grid-cols-[200px_1fr_auto] sm:gap-6">
            <dt className="text-[15px] text-muted-foreground">{a.label}</dt>
            <dd className="text-[15px] whitespace-pre-wrap">
              {a.value}
              <span className="ml-2 text-xs text-muted-foreground">
                {a.source === 'notes' ? 'from your notes' : 'suggested'}
              </span>
            </dd>
            <Link
              href={`${editHref}#section-${a.sectionId ?? 'basics'}`}
              className="text-[15px] font-medium text-primary hover:underline"
            >
              Change
            </Link>
          </div>
        ))}
      </dl>
      <div className="mt-4 flex justify-end">
        <Button
          loading={pending}
          onClick={() =>
            start(async () => {
              try {
                await confirm(answers.map((a) => a.fieldId));
              } catch {
                toast.error('Couldn’t save. Try again.');
              }
            })
          }
        >
          {!pending && <Check aria-hidden />}
          {answers.length === 1 ? 'It’s right' : 'They’re right'}
        </Button>
      </div>
    </section>
  );
}

/**
 * The PM agent's questions: what a project manager would still ask before the team starts.
 * Budget comes first and must be answered before sending; "Not sure yet" is an answer.
 */
export function PmQuestions({
  pm,
  answer,
}: {
  pm: Promise<PmReview | null>;
  answer: (answers: Record<string, string>) => Promise<void>;
}) {
  const review = use(pm);
  const [values, setValues] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();
  if (!review?.questions.length) return null;

  const save = (extra: Record<string, string> = {}) =>
    start(async () => {
      try {
        await answer({ ...values, ...extra });
        setValues({});
      } catch {
        toast.error('Couldn’t save your answers. Try again.');
      }
    });
  const hasAnswers = Object.values(values).some((v) => v.trim());

  return (
    <section className={card} aria-labelledby="pm-questions">
      <h2 id="pm-questions" className="flex items-center gap-2 text-[17px] font-semibold">
        <ClipboardList className="size-5 text-primary" aria-hidden />A few questions from the
        project manager
      </h2>
      <p className="mt-1 text-[15px] text-muted-foreground">
        Answering now saves the team a round of back and forth. Your answers go into the brief.
      </p>
      <ol className="mt-5 space-y-5">
        {review.questions.map((q) => (
          <li key={q.id}>
            <label htmlFor={`pm-${q.id}`} className="block text-[15px] font-medium">
              {q.question}
              {q.blocking && (
                <span className="ml-2 rounded-full bg-[#fff1df] px-2 py-0.5 text-xs font-medium text-[#8a4b00] dark:bg-[#3a2a12] dark:text-[#ffb35c]">
                  Needed to send
                </span>
              )}
            </label>
            {q.why && <p className="mt-0.5 text-sm text-muted-foreground">{q.why}</p>}
            <div className="mt-2 flex flex-col gap-2 sm:flex-row">
              <textarea
                id={`pm-${q.id}`}
                rows={1}
                value={values[q.id] ?? ''}
                onChange={(e) => setValues((v) => ({ ...v, [q.id]: e.target.value }))}
                className="block min-h-11 w-full resize-y rounded-xl border border-input bg-background px-4 py-2.5 text-[15px] outline-none focus-visible:border-primary focus-visible:ring-4 focus-visible:ring-primary/15"
              />
              {q.blocking && (
                <Button
                  variant="secondary"
                  size="sm"
                  className="sm:h-11"
                  disabled={pending}
                  onClick={() => save({ [q.id]: NOT_SURE })}
                >
                  {NOT_SURE}
                </Button>
              )}
            </div>
          </li>
        ))}
      </ol>
      <div className="mt-5 flex justify-end">
        <Button loading={pending} disabled={!hasAnswers} onClick={() => save()}>
          Save answers
        </Button>
      </div>
    </section>
  );
}
