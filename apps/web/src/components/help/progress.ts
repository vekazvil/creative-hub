'use client';

import { useCallback, useSyncExternalStore } from 'react';

/*
 * Which guides a person has gone through, kept in their browser. It is a convenience (a tick on
 * the card), not a record: nothing is stored on the server.
 */

const KEY = 'creative-hub:help-done';
const EVENT = 'creative-hub:help-done';

function read(): string {
  try {
    return window.localStorage.getItem(KEY) ?? '[]';
  } catch {
    return '[]';
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

function parse(raw: string): string[] {
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

/** The ids of the guides done, e.g. `employee:send-a-request`, and how to tick one. */
export function useHelpDone() {
  // The server and the first paint know nothing: ticks appear once the browser has read them.
  const raw = useSyncExternalStore(subscribe, read, () => '[]');
  const done = parse(raw);
  const markDone = useCallback((id: string) => {
    const current = parse(read());
    if (current.includes(id)) return;
    try {
      window.localStorage.setItem(KEY, JSON.stringify([...current, id]));
    } catch {
      // Private mode or a full store: the guide still works, it just isn't ticked.
    }
    window.dispatchEvent(new Event(EVENT));
  }, []);
  return { done, markDone };
}
