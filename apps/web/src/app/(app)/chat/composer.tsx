'use client';

import { ArrowUp } from 'lucide-react';
import type { RefObject } from 'react';

import { appendSpoken, VoiceButton } from '@/components/request/voice-button';
import { cn } from '@/lib/utils';

/** The message box of the Chat tab: text, voice and send. */
export function Composer({
  inputRef,
  value,
  onChange,
  onSend,
  disabled,
  placeholder,
  label = 'Message Creative Hub',
}: {
  inputRef: RefObject<HTMLTextAreaElement | null>;
  value: string;
  onChange: (v: string) => void;
  onSend: () => void;
  disabled: boolean;
  placeholder: string;
  /** For screen readers. */
  label?: string;
}) {
  const canSend = !!value.trim() && !disabled;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSend();
      }}
      className="rounded-[26px] bg-background p-2 shadow-[0_0_0_1px_rgb(0_0_0/0.07),0_2px_4px_rgb(0_0_0/0.03),0_12px_32px_-8px_rgb(0_0_0/0.12)] transition-shadow duration-300 focus-within:shadow-[0_0_0_1px_rgb(0_113_227/0.45),0_0_0_5px_rgb(0_113_227/0.10),0_12px_32px_-8px_rgb(0_0_0/0.14)] dark:shadow-[0_0_0_1px_rgb(255_255_255/0.12)]"
    >
      <label htmlFor="chat-input" className="sr-only">
        {label}
      </label>
      <div className="flex items-end gap-2">
        <textarea
          ref={inputRef}
          id="chat-input"
          rows={1}
          value={value}
          autoFocus
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              onSend();
            }
          }}
          placeholder={placeholder}
          className="block max-h-[200px] min-h-10 flex-1 resize-none bg-transparent px-3 py-2 text-[16px] leading-6 outline-none placeholder:text-muted-foreground/60"
        />
        <VoiceButton onText={(spoken) => onChange(appendSpoken(value, spoken))} />
        <button
          type="submit"
          disabled={!canSend}
          aria-label="Send"
          className={cn(
            'flex size-10 shrink-0 items-center justify-center rounded-full transition-all duration-200 ease-(--ease-apple)',
            canSend
              ? 'bg-foreground text-background hover:scale-105 active:scale-95'
              : 'bg-secondary text-muted-foreground/60',
          )}
        >
          <ArrowUp className="size-5" strokeWidth={2.25} />
        </button>
      </div>
    </form>
  );
}
