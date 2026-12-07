'use client';

import type { IntakeQuestion, RequestFormData } from '@creative-hub/core';
import { ArrowUp, ChevronDown, Sparkles } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useRef, useState } from 'react';

import { QuestionCards } from '@/app/(app)/chat/question-cards';
import { LogoMark } from '@/components/brand/logo';
import type { FormAssistResult } from '@/lib/form-assist';
import { cn } from '@/lib/utils';

import { appendSpoken, VoiceButton } from './voice-button';

const ease = [0.22, 1, 0.36, 1] as const;

export interface FormAssistProps {
  /** One message with the form's answers as they are on the page right now. */
  send: (
    text: string,
    form: { values: RequestFormData['values']; meta: RequestFormData['meta'] },
  ) => Promise<FormAssistResult>;
  /** The conversation so far (the chat the form came from, or earlier turns on it). */
  messages: { role: 'user' | 'assistant'; content: string }[];
  ask: IntakeQuestion | null;
  /** Speech to text endpoint, when not the signed-in one (public link). */
  voiceEndpoint?: string;
}

/**
 * The assistant on top of the form: the person talks or types ("for Friday Dec 12, the trade
 * show, La Costeña") and it fills the fields, marked "From the chat" or "AI suggestion". It then
 * asks only for what is still missing. Filling the form by hand works the same without it.
 */
export function FormAssistant({
  send,
  messages: initialMessages,
  ask: initialAsk,
  voiceEndpoint,
  labelOf,
  onGoTo,
}: Omit<FormAssistProps, 'send'> & {
  send: (text: string) => Promise<FormAssistResult>;
  labelOf: (fieldId: string) => string | undefined;
  onGoTo: (fieldId: string) => void;
}) {
  const [messages, setMessages] = useState(initialMessages);
  const [ask, setAsk] = useState(initialAsk);
  const [text, setText] = useState('');
  const [thinking, setThinking] = useState(false);
  const [error, setError] = useState<string>();
  const [filled, setFilled] = useState<string[]>([]);
  const [showAll, setShowAll] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  async function submit(value = text) {
    const content = value.trim();
    if (!content || thinking) return;
    setThinking(true);
    setError(undefined);
    setMessages((m) => [...m, { role: 'user', content }]);
    setText('');
    const res = await send(content).catch(
      () => ({ ok: false, error: 'The assistant didn’t answer. Try again.' }) as const,
    );
    setThinking(false);
    if (!res.ok) {
      setError(res.error);
      setMessages((m) => m.slice(0, -1));
      setText(content);
      return;
    }
    setMessages((m) => [...m, { role: 'assistant', content: res.reply }]);
    setAsk(res.ask);
    // The form applies the changes itself (see `RequestForm`); here they are only named.
    setFilled(Object.keys(res.changes));
    inputRef.current?.focus();
  }

  const last = [...messages].reverse().find((m) => m.role === 'assistant');
  const earlier = messages.slice(0, last ? messages.lastIndexOf(last) : messages.length);
  const filledLabels = filled.flatMap((id) => {
    const label = labelOf(id);
    return label ? [{ id, label }] : [];
  });

  return (
    <section
      aria-label="Assistant"
      className="rounded-3xl bg-card p-5 shadow-(--shadow-card) sm:p-6"
    >
      <div className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground">
          <Sparkles className="size-[18px]" />
        </span>
        <div className="min-w-0">
          <h2 className="text-[17px] font-semibold">Fill it faster: talk or type</h2>
          <p className="mt-0.5 text-[15px] text-muted-foreground">
            Say what you need, for example “For Friday, December 12, for the trade show, La
            Costeña.” I fill the fields and ask only what is missing. Every field stays editable.
          </p>
        </div>
      </div>

      {earlier.length > 0 && (
        <div className="mt-4">
          <button
            type="button"
            onClick={() => setShowAll((v) => !v)}
            className="inline-flex items-center gap-1 text-[14px] font-medium text-primary"
            aria-expanded={showAll}
          >
            {showAll ? 'Hide the conversation' : `Show the conversation (${earlier.length})`}
            <ChevronDown className={cn('size-4 transition-transform', showAll && 'rotate-180')} />
          </button>
          <AnimatePresence initial={false}>
            {showAll && (
              <motion.ol
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="mt-3 max-h-72 space-y-3 overflow-auto"
              >
                {earlier.map((m, i) => (
                  <li
                    key={i}
                    className={cn(
                      'text-[15px] leading-relaxed whitespace-pre-wrap',
                      m.role === 'user'
                        ? 'ml-auto w-fit max-w-[85%] rounded-2xl bg-muted px-3.5 py-2'
                        : 'text-foreground/80',
                    )}
                  >
                    {m.content}
                  </li>
                ))}
              </motion.ol>
            )}
          </AnimatePresence>
        </div>
      )}

      <AnimatePresence initial={false} mode="popLayout">
        {(last || thinking) && (
          <motion.div
            key={thinking ? 'thinking' : messages.length}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3, ease }}
            className="mt-5 flex gap-3"
          >
            <LogoMark className="mt-0.5 size-6 shrink-0" />
            <div className="min-w-0 flex-1 text-[15px] leading-[1.65] whitespace-pre-wrap">
              {thinking ? (
                <span className="text-muted-foreground">Reading and filling the form…</span>
              ) : (
                <>
                  {last!.content}
                  {filledLabels.length > 0 && (
                    <p className="mt-3 flex flex-wrap items-center gap-1.5 text-[13px] text-muted-foreground">
                      Filled:
                      {filledLabels.map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => onGoTo(f.id)}
                          className="rounded-full bg-accent px-2.5 py-0.5 text-[13px] font-medium text-accent-foreground hover:underline"
                        >
                          {f.label}
                        </button>
                      ))}
                    </p>
                  )}
                  {ask && (
                    <QuestionCards
                      key={`${messages.length}-${ask.fieldId}`}
                      question={ask}
                      disabled={thinking}
                      onAnswer={(answer) => void submit(answer)}
                    />
                  )}
                </>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
        className="mt-5 flex items-end gap-2 rounded-[22px] bg-background p-1.5 shadow-[0_0_0_1px_rgb(0_0_0/0.08)] transition-shadow focus-within:shadow-[0_0_0_1px_rgb(0_113_227/0.45),0_0_0_4px_rgb(0_113_227/0.10)] dark:shadow-[0_0_0_1px_rgb(255_255_255/0.12)]"
      >
        <label htmlFor="form-assistant-input" className="sr-only">
          Tell the assistant about your request
        </label>
        <textarea
          ref={inputRef}
          id="form-assistant-input"
          rows={1}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void submit();
            }
          }}
          placeholder={messages.length ? 'Answer, or tell me more' : 'Tell me about your request'}
          className="block max-h-40 min-h-10 flex-1 resize-none bg-transparent px-3 py-2 text-[16px] leading-6 outline-none placeholder:text-muted-foreground/60"
        />
        <VoiceButton
          endpoint={voiceEndpoint}
          onText={(spoken) => setText((t) => appendSpoken(t, spoken))}
        />
        <button
          type="submit"
          disabled={!text.trim() || thinking}
          aria-label="Send"
          className={cn(
            'flex size-10 shrink-0 items-center justify-center rounded-full transition-all duration-200 ease-(--ease-apple)',
            text.trim() && !thinking
              ? 'bg-foreground text-background hover:scale-105 active:scale-95'
              : 'bg-secondary text-muted-foreground/60',
          )}
        >
          <ArrowUp className="size-5" strokeWidth={2.25} />
        </button>
      </form>
      {error && (
        <p role="alert" className="mt-2 text-[14px] text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}
