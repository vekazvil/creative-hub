'use client';

import { Mic, Square } from 'lucide-react';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';

import { cn } from '@/lib/utils';

/* The Web Speech API is not in TypeScript's DOM types; this is the part we use. */
interface SpeechResultEvent {
  resultIndex: number;
  results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
}
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: SpeechResultEvent) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type RecognitionCtor = new () => Recognition;

function recognitionCtor(): RecognitionCtor | undefined {
  if (typeof window === 'undefined') return undefined;
  const w = window as unknown as {
    SpeechRecognition?: RecognitionCtor;
    webkitSpeechRecognition?: RecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

const noop = () => () => {};

/**
 * Speak instead of typing. Each finished phrase is handed to `onText`; the caller adds it to
 * its field. Renders nothing where the browser has no speech recognition (e.g. Firefox).
 */
export function VoiceButton({
  onText,
  className,
}: {
  onText: (text: string) => void;
  className?: string;
}) {
  const supported = useSyncExternalStore(
    noop,
    () => !!recognitionCtor(),
    () => false,
  );
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string>();
  const rec = useRef<Recognition | null>(null);
  const handler = useRef(onText);
  useEffect(() => {
    handler.current = onText;
  }, [onText]);
  useEffect(() => () => rec.current?.abort(), []);

  if (!supported) return null;

  function toggle() {
    if (listening) {
      rec.current?.stop();
      return;
    }
    const Ctor = recognitionCtor();
    if (!Ctor) return;
    const r = new Ctor();
    r.lang = navigator.language || 'en-US';
    r.continuous = true;
    r.interimResults = false;
    r.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const result = e.results[i]!;
        if (result.isFinal) handler.current(result[0].transcript.trim());
      }
    };
    r.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed')
        setError('Allow the microphone in your browser to speak.');
      else if (e.error !== 'no-speech' && e.error !== 'aborted')
        setError('We could not hear that. Try again.');
    };
    r.onend = () => setListening(false);
    rec.current = r;
    setError(undefined);
    try {
      r.start();
      setListening(true);
    } catch {
      setError('We could not start the microphone.');
    }
  }

  return (
    <span className={cn('inline-flex items-center gap-2', className)}>
      {error && (
        <span role="alert" className="text-xs text-destructive">
          {error}
        </span>
      )}
      <button
        type="button"
        onClick={toggle}
        aria-pressed={listening}
        aria-label={listening ? 'Stop listening' : 'Speak instead of typing'}
        title={listening ? 'Stop listening' : 'Speak instead of typing'}
        className={cn(
          'relative flex size-10 shrink-0 items-center justify-center rounded-full transition-all duration-200 ease-(--ease-apple) outline-none focus-visible:ring-4 focus-visible:ring-ring/25 active:scale-95',
          listening
            ? 'bg-destructive text-white'
            : 'bg-secondary text-muted-foreground hover:text-foreground',
        )}
      >
        {listening && (
          <span
            aria-hidden
            className="absolute inset-0 animate-ping rounded-full bg-destructive/40"
          />
        )}
        {listening ? (
          <Square className="relative size-3.5 fill-current" aria-hidden />
        ) : (
          <Mic className="size-[18px]" aria-hidden />
        )}
      </button>
    </span>
  );
}

/** Adds a spoken phrase to what is already in a text field. */
export function appendSpoken(current: string, spoken: string): string {
  if (!spoken) return current;
  const base = current.trimEnd();
  return base ? `${base} ${spoken}` : spoken;
}
