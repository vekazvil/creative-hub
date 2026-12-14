'use client';

import { RefreshCw } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { toast } from 'sonner';

import { syncMondayForEveryone } from '@/app/(app)/notifications/actions';

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * Admins only, in the top bar: reads everything the app takes from Monday right now, so the
 * app shows what the board says without waiting for the background run.
 */
export function MondaySyncButton() {
  const router = useRouter();
  const [syncing, start] = useTransition();

  function sync() {
    start(async () => {
      try {
        const res = await syncMondayForEveryone();
        if (!res.synced) {
          toast.error('Monday isn’t connected.');
          return;
        }
        router.refresh();
        if (!res.done) {
          toast('Still reading Monday', {
            description: 'Monday is slow. The rest will show up in a moment.',
          });
          return;
        }
        const read = [
          count(res.projects, 'open project', 'open projects'),
          count(res.requests, 'request', 'requests'),
          count(res.board, 'item on the board', 'items on the board'),
        ].join(' · ');
        if (res.failed.length)
          toast.error('Part of Monday couldn’t be read', {
            description: `Not read: ${res.failed.join(', ')}. Read: ${read}. Try again.`,
          });
        else toast.success('Synced with Monday', { description: read });
      } catch {
        toast.error('Couldn’t sync with Monday. Try again.');
      }
    });
  }

  return (
    <button
      type="button"
      onClick={sync}
      disabled={syncing}
      aria-busy={syncing}
      title="Read everything from Monday now"
      className="flex h-[42px] items-center gap-2 rounded-full border border-line bg-white px-3 text-sm font-medium text-ink transition-colors outline-none hover:bg-field focus-visible:ring-4 focus-visible:ring-ink/15 disabled:cursor-default sm:px-4"
    >
      <RefreshCw
        className={`size-4 ${syncing ? 'animate-spin motion-reduce:animate-none' : ''}`}
        strokeWidth={2}
        aria-hidden
      />
      <span className="hidden md:inline">{syncing ? 'Syncing…' : 'Sync with Monday'}</span>
      <span className="sr-only md:hidden">
        {syncing ? 'Syncing with Monday' : 'Sync with Monday'}
      </span>
    </button>
  );
}
