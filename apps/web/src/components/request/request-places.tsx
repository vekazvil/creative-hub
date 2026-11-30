import { ArrowUpRight, FolderOpen, Hash, SquareKanban } from 'lucide-react';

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
  slackWanted = true,
  layout = 'list',
}: {
  places: RequestPlacesData;
  /** "tiles": three cards side by side, for a wide page. "list": rows, for a narrow card. */
  layout?: 'list' | 'tiles';
  /** Waiting for approval: nothing is set up until it is approved. */
  waiting: boolean;
  /** Which integrations are connected at all. */
  integrations: { monday: boolean; drive: boolean; slack: boolean };
  /** False when the requester did not ask for a Slack channel when sending. */
  slackWanted?: boolean;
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
      icon: SquareKanban,
      hint: 'Where the creative team tracks the work.',
      href: places.mondayUrl,
      status: status(integrations.monday, places.onMonday),
    },
    {
      label: 'Drive folder',
      icon: FolderOpen,
      hint: 'Your brief and files.',
      href: places.driveUrl,
      status: status(integrations.drive),
    },
    {
      label: 'Slack channel',
      icon: Hash,
      hint: 'Where the team talks about it.',
      href: places.slackUrl,
      status: integrations.slack && !slackWanted ? 'Not asked for' : status(integrations.slack),
    },
  ];
  if (layout === 'tiles')
    return (
      <ul className="grid gap-3 sm:grid-cols-3">
        {rows.map((r) => {
          const Icon = r.icon;
          const body = (
            <>
              <div className="flex items-start justify-between gap-2">
                <span
                  className={cn(
                    'flex size-10 items-center justify-center rounded-xl',
                    r.href
                      ? 'bg-accent text-accent-foreground'
                      : 'bg-secondary text-muted-foreground',
                  )}
                >
                  <Icon className="size-5" aria-hidden />
                </span>
                {r.href && (
                  <ArrowUpRight
                    className="size-4 text-muted-foreground transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary"
                    aria-hidden
                  />
                )}
              </div>
              <div className="mt-3 text-[15px] font-semibold">{r.label}</div>
              <p className="mt-0.5 text-[13px] text-muted-foreground">{r.hint}</p>
              {!r.href && (
                <span
                  className={cn(
                    'mt-3 inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium',
                    r.status === 'Not connected yet'
                      ? 'bg-secondary text-muted-foreground'
                      : 'bg-accent text-accent-foreground',
                  )}
                >
                  {r.status}
                </span>
              )}
            </>
          );
          return (
            <li key={r.label}>
              {r.href ? (
                <a
                  href={r.href}
                  target="_blank"
                  rel="noreferrer"
                  className="group block h-full rounded-2xl border border-border p-4 transition-colors duration-200 hover:border-primary/40 hover:bg-muted/50"
                >
                  {body}
                </a>
              ) : (
                <div className="h-full rounded-2xl border border-dashed border-border p-4">
                  {body}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    );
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
