'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

/*
 * The thin bar along the top of the window while a page loads. Next.js has none of its own: it
 * starts when a link to another page inside the app is clicked (or `startNavigationProgress` is
 * called before `router.push`), and finishes when the address changes.
 */

const listeners = new Set<() => void>();

/** Starts the bar; call it right before `router.push` / `router.replace` to another page. */
export function startNavigationProgress() {
  listeners.forEach((l) => l());
}

/** A plain left click on a link to another page of this app, in this tab. */
function isAppNavigation(e: MouseEvent): boolean {
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return false;
  const target = e.target instanceof Element ? e.target : null;
  const a = target?.closest('a[href]');
  if (!(a instanceof HTMLAnchorElement)) return false;
  // A button inside a link (e.g. "rename" on a chat row) does its own thing.
  if (target?.closest('button') && a.contains(target.closest('button'))) return false;
  if ((a.target && a.target !== '_self') || a.hasAttribute('download')) return false;
  const url = new URL(a.href, window.location.href);
  if (url.origin !== window.location.origin) return false;
  // The same page, or only another #anchor on it: nothing loads.
  return url.pathname !== window.location.pathname || url.search !== window.location.search;
}

/** Shown only when loading takes longer than this, so quick pages don't flash it. */
const SHOW_AFTER_MS = 120;
/** Gives up if the address never changes (a cancelled click, a redirect back to the same page). */
const GIVE_UP_MS = 12_000;

type Phase = 'idle' | 'waiting' | 'loading' | 'finishing';

export function NavigationProgress() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const [phase, setPhase] = useState<Phase>('idle');
  const timers = useRef<number[]>([]);

  const clear = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
  };

  useEffect(() => {
    const start = () => {
      clear();
      setPhase('waiting');
      timers.current.push(
        window.setTimeout(() => setPhase((p) => (p === 'waiting' ? 'loading' : p)), SHOW_AFTER_MS),
        window.setTimeout(() => setPhase('idle'), GIVE_UP_MS),
      );
    };
    const onClick = (e: MouseEvent) => {
      if (isAppNavigation(e)) start();
    };
    listeners.add(start);
    document.addEventListener('click', onClick, true);
    return () => {
      listeners.delete(start);
      document.removeEventListener('click', onClick, true);
      clear();
    };
  }, []);

  // The new page is on screen: fill the bar and fade it out.
  useEffect(() => {
    clear();
    setPhase((p) => {
      if (p === 'loading') {
        timers.current.push(window.setTimeout(() => setPhase('idle'), 400));
        return 'finishing';
      }
      return 'idle';
    });
  }, [pathname, search]);

  const visible = phase === 'loading' || phase === 'finishing';
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-x-0 top-0 z-[100] h-[3px]"
      style={{
        opacity: visible ? 1 : 0,
        // Fades out only after it reached the end.
        transition: visible ? 'opacity 150ms ease' : 'opacity 300ms ease 150ms',
      }}
    >
      <div
        className="h-full origin-left rounded-r-full bg-primary shadow-[0_0_8px_var(--primary)]"
        style={{
          // Full while fading out; back to the start, without animating, when the next one begins.
          transform: `scaleX(${phase === 'waiting' ? 0 : phase === 'loading' ? 0.85 : 1})`,
          // Creeps toward 85% while waiting, then snaps to the end once the page is there.
          transition:
            phase === 'loading'
              ? 'transform 10s cubic-bezier(0.08, 0.8, 0.2, 1)'
              : phase === 'finishing'
                ? 'transform 200ms ease-out'
                : 'none',
        }}
      />
    </div>
  );
}
