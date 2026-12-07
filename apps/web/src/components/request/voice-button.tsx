'use client';

import { ChevronDown, Loader2, Mic, Square } from 'lucide-react';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';

/** Long enough for a full brief, small enough for one upload. */
const MAX_SECONDS = 180;
const MIN_MS = 600;

/* ---------- spoken language: one choice for every microphone, kept in the browser ---------- */

export type VoiceLanguage = 'auto' | 'es' | 'en';
const LANGUAGES: { value: VoiceLanguage; short: string; label: string }[] = [
  { value: 'auto', short: 'Auto', label: 'Auto (Spanish, English or both)' },
  { value: 'es', short: 'ES', label: 'Español' },
  { value: 'en', short: 'EN', label: 'English' },
];
const STORAGE_KEY = 'creative-hub.voice-language';
const listeners = new Set<() => void>();

function readLanguage(): VoiceLanguage {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return v === 'es' || v === 'en' ? v : 'auto';
  } catch {
    return 'auto';
  }
}
function setLanguage(v: VoiceLanguage) {
  try {
    localStorage.setItem(STORAGE_KEY, v);
  } catch {
    // private mode: the choice lasts until the page reloads
  }
  listeners.forEach((l) => l());
}
function subscribeLanguage(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

const noop = () => () => {};
function canRecord() {
  return (
    typeof window !== 'undefined' &&
    typeof MediaRecorder !== 'undefined' &&
    !!navigator.mediaDevices?.getUserMedia
  );
}

/** The first format this browser records in: webm in Chrome and Firefox, mp4 in Safari. */
function pickFormat(): { mimeType?: string; ext: string } {
  for (const [mimeType, ext] of [
    ['audio/webm;codecs=opus', 'webm'],
    ['audio/webm', 'webm'],
    ['audio/mp4', 'mp4'],
    ['audio/ogg;codecs=opus', 'ogg'],
  ] as const) {
    if (MediaRecorder.isTypeSupported(mimeType)) return { mimeType, ext };
  }
  return { ext: 'webm' };
}

type State = 'idle' | 'recording' | 'transcribing';

/**
 * Speak instead of typing. Records, sends the audio to OpenAI speech to text (Spanish, English
 * or both in one sentence) and hands the text to `onText`; the caller puts it in its field, so
 * the person sees what was heard and can fix it before sending.
 */
export function VoiceButton({
  onText,
  className,
  endpoint = '/api/voice',
}: {
  onText: (text: string) => void;
  className?: string;
  /** Speech to text route; a public link adds its token. */
  endpoint?: string;
}) {
  const supported = useSyncExternalStore(noop, canRecord, () => false);
  const language = useSyncExternalStore(subscribeLanguage, readLanguage, () => 'auto' as const);
  const [state, setState] = useState<State>('idle');
  const [seconds, setSeconds] = useState(0);
  const [message, setMessage] = useState<{ text: string; error?: boolean }>();

  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const request = useRef<AbortController | null>(null);
  /** False once the button is gone, and true while the browser is still asking for the mic. */
  const alive = useRef(true);
  const starting = useRef(false);
  const handler = useRef(onText);
  useEffect(() => {
    handler.current = onText;
  }, [onText]);

  // Count while recording, and stop at the limit.
  useEffect(() => {
    if (state !== 'recording') return;
    const started = Date.now();
    const id = setInterval(() => {
      const s = Math.floor((Date.now() - started) / 1000);
      setSeconds(s);
      if (s >= MAX_SECONDS) recorder.current?.stop();
    }, 250);
    return () => clearInterval(id);
  }, [state]);

  // The hint after a result fades on its own.
  useEffect(() => {
    if (!message || message.error) return;
    const id = setTimeout(() => setMessage(undefined), 6000);
    return () => clearTimeout(id);
  }, [message]);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      request.current?.abort();
      if (recorder.current?.state === 'recording') {
        recorder.current.ondataavailable = null;
        recorder.current.onstop = null;
        recorder.current.stop();
      }
      stream.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  if (!supported) return null;

  async function start() {
    // The permission prompt can stay open for a while; a second click must not start twice.
    if (starting.current) return;
    starting.current = true;
    setMessage(undefined);
    let media: MediaStream;
    try {
      media = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
    } catch (err) {
      starting.current = false;
      if (!alive.current) return;
      const denied = err instanceof DOMException && err.name === 'NotAllowedError';
      setMessage({
        text: denied
          ? 'Allow the microphone in your browser to speak.'
          : 'We could not find a microphone.',
        error: true,
      });
      return;
    }
    starting.current = false;
    if (!alive.current) {
      media.getTracks().forEach((t) => t.stop());
      return;
    }
    const format = pickFormat();
    // Speech needs little; a fixed rate keeps three minutes well under the upload limit.
    const rec = new MediaRecorder(media, {
      audioBitsPerSecond: 48_000,
      ...(format.mimeType && { mimeType: format.mimeType }),
    });
    const chunks: Blob[] = [];
    let startedAt = 0;
    rec.onstart = (e) => {
      startedAt = e.timeStamp;
    };
    rec.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    rec.onstop = (e) => {
      media.getTracks().forEach((t) => t.stop());
      stream.current = null;
      recorder.current = null;
      if (e.timeStamp - startedAt < MIN_MS || chunks.length === 0) {
        setState('idle');
        setMessage({ text: 'Hold on a little longer while you speak.', error: true });
        return;
      }
      const type = rec.mimeType || format.mimeType || 'audio/webm';
      void send(new File(chunks, `voice.${format.ext}`, { type: type.split(';')[0] }));
    };
    stream.current = media;
    recorder.current = rec;
    rec.start(1000);
    setSeconds(0);
    setState('recording');
  }

  async function send(audio: File) {
    setState('transcribing');
    const body = new FormData();
    body.set('audio', audio);
    if (language !== 'auto') body.set('language', language);
    const controller = new AbortController();
    request.current = controller;
    try {
      const res = await fetch(endpoint, { method: 'POST', body, signal: controller.signal });
      const data = (await res.json().catch(() => ({}))) as { text?: string; error?: string };
      if (!res.ok) throw new Error(data.error ?? 'We could not understand that. Try again.');
      const text = data.text?.trim();
      if (!text) {
        setMessage({ text: 'We did not hear any words. Try again.', error: true });
      } else {
        handler.current(text);
        setMessage({ text: 'Check what I heard, then send.' });
      }
    } catch (err) {
      if (controller.signal.aborted) return;
      setMessage({
        text: err instanceof Error ? err.message : 'We could not understand that. Try again.',
        error: true,
      });
    } finally {
      if (request.current === controller) request.current = null;
      setState('idle');
    }
  }

  function toggle() {
    if (state === 'recording') recorder.current?.stop();
    else if (state === 'idle') void start();
  }

  const current = LANGUAGES.find((l) => l.value === language) ?? LANGUAGES[0]!;
  const time = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  const label =
    state === 'recording'
      ? 'Stop and use what I said'
      : state === 'transcribing'
        ? 'Writing down what you said'
        : 'Speak instead of typing';

  return (
    <span className={cn('inline-flex items-center gap-1.5', className)}>
      <span aria-live="polite" className="contents">
        {message && state === 'idle' && (
          <span
            role={message.error ? 'alert' : undefined}
            className={cn(
              'max-w-56 text-xs leading-tight',
              message.error ? 'text-destructive' : 'text-muted-foreground',
            )}
          >
            {message.text}
          </span>
        )}
        {state === 'recording' && (
          <span className="text-xs text-muted-foreground tabular-nums">{time}</span>
        )}
      </span>

      <DropdownMenu>
        <DropdownMenuTrigger
          disabled={state !== 'idle'}
          aria-label={`Spoken language: ${current.label}`}
          title="Spoken language"
          className="flex h-8 items-center gap-0.5 rounded-full px-2 text-xs font-medium text-muted-foreground transition-colors outline-none hover:bg-secondary hover:text-foreground focus-visible:ring-4 focus-visible:ring-ring/25 disabled:opacity-40"
        >
          {current.short}
          <ChevronDown className="size-3" aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuLabel>I will speak in</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={language}
            onValueChange={(v) => setLanguage(v as VoiceLanguage)}
          >
            {LANGUAGES.map((l) => (
              <DropdownMenuRadioItem key={l.value} value={l.value}>
                {l.label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>

      <button
        type="button"
        onClick={toggle}
        disabled={state === 'transcribing'}
        aria-pressed={state === 'recording'}
        aria-label={label}
        title={label}
        className={cn(
          'relative flex size-10 shrink-0 items-center justify-center rounded-full transition-all duration-200 ease-(--ease-apple) outline-none focus-visible:ring-4 focus-visible:ring-ring/25 active:scale-95 disabled:active:scale-100',
          state === 'recording'
            ? 'bg-destructive text-white'
            : 'bg-secondary text-muted-foreground hover:text-foreground',
        )}
      >
        {state === 'recording' && (
          <span
            aria-hidden
            className="absolute inset-0 animate-ping rounded-full bg-destructive/40"
          />
        )}
        {state === 'recording' ? (
          <Square className="relative size-3.5 fill-current" aria-hidden />
        ) : state === 'transcribing' ? (
          <Loader2 className="size-[18px] animate-spin" aria-hidden />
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
