'use client';

import type { RefObject } from 'react';

import { HubIcon } from '@/components/app/hub-icon';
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
      className="rounded-2xl border border-line bg-field py-[13px] pr-[13px] pl-2.5 transition-shadow duration-300 focus-within:ring-4 focus-within:ring-ink/10"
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
          className="block max-h-[200px] min-h-11 flex-1 resize-none bg-transparent px-3 py-2.5 text-[16px] leading-6 text-foreground outline-none placeholder:text-subtle"
        />
        <VoiceButton onText={(spoken) => onChange(appendSpoken(value, spoken))} />
        <button
          type="submit"
          disabled={!canSend}
          aria-label="Send"
          className={cn(
            'flex size-11 shrink-0 items-center justify-center rounded-full bg-ink text-white transition-all duration-200 ease-(--ease-apple) outline-none focus-visible:ring-4 focus-visible:ring-ink/20',
            canSend ? 'hover:scale-105 active:scale-95' : 'cursor-default opacity-40',
          )}
        >
          <HubIcon name="arrow-up" />
        </button>
      </div>
    </form>
  );
}
