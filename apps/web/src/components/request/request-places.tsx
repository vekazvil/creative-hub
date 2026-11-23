import { ArrowUpRight } from 'lucide-react';

import { cn } from '@/lib/utils';

export interface RequestPlacesData {
  mondayUrl?: string;
  driveUrl?: string;
  slackUrl?: string;
  onMonday: boolean;
}

/**
 * "Where your request is kept": Monday, Drive and Slack, each a link once it exists. Until then
 * the row says why it isn't there yet, so the requester always sees all three places.
 */
export function RequestPlaces({
  places,
  waiting,
  integrations,
}: {
  places: RequestPlacesData;
  /** Waiting for approval: nothing is set up until it is approved. */
  waiting: boolean;
  /** Which integrations are connected at all. */
  integrations: { monday: boolean; drive: boolean; slack: boolean };
}) {
  const status = (on: boolean, exists?: boolean) =>
    !on
      ? 'Not connected yet'
      : waiting
        ? 'After approval'
        : exists
          ? 'On the board'
          : 'Being set up';
  const rows = [
    {
      label: 'Monday item',
      hint: 'Where the creative team tracks the work.',
      href: places.mondayUrl,
      status: status(integrations.monday, places.onMonday),
    },
    {
      label: 'Drive folder',
      hint: 'Your brief and files.',
      href: places.driveUrl,
      status: status(integrations.drive),
    },
    {
      label: 'Slack channel',
      hint: 'Where the team talks about it.',
      href: places.slackUrl,
      status: status(integrations.slack),
    },
  ];
  return (
    <section aria-labelledby="request-places" className="mt-8">
      <h2 id="request-places" className="text-[15px] font-semibold">
        Where your request is kept
      </h2>
      <ul className="mt-3 divide-y divide-border rounded-2xl border border-border">
        {rows.map((r) => (
          <li key={r.label} className="flex items-center justify-between gap-4 px-4 py-3">
            <div>
              <div className="text-[15px] font-medium">{r.label}</div>
              <div className="text-sm text-muted-foreground">{r.hint}</div>
            </div>
            {r.href ? (
              <a
                href={r.href}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-border px-4 text-sm font-medium transition-colors hover:bg-muted"
              >
                Open
                <ArrowUpRight className="size-4 text-muted-foreground" aria-hidden />
              </a>
            ) : (
              <span
                className={cn(
                  'shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium',
                  r.status === 'Not connected yet'
                    ? 'bg-secondary text-muted-foreground'
                    : 'bg-accent text-accent-foreground',
                )}
              >
                {r.status}
              </span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
