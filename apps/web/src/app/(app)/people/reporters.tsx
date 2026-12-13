import Link from 'next/link';

export interface ReporterRow {
  id: string;
  name: string;
  email: string;
  company: string | null;
  links: number;
  linksOn: number;
  sent: number;
  lastSentAt: string | null;
  lastRequest: { id: string; title: string | null } | null;
  /** Who made the reporter's links. */
  linkOwners: string[];
}

const day = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

/**
 * Reporters: people outside Creative Hub a public link was made for, and anyone who sent a
 * request through a public link with their name and email. No account. Here admins see who they
 * are and what came in.
 */
export function Reporters({ reporters, me }: { reporters: ReporterRow[]; me: string }) {
  return (
    <section className="mt-14">
      <h2 className="text-[24px] font-semibold">Reporters</h2>
      <p className="mt-1 max-w-xl text-[15px] text-muted-foreground">
        People outside Creative Hub who send requests through a public link: the person a link was
        made for, and anyone who gave their name and email when sending. They have no account.
      </p>
      {reporters.length === 0 ? (
        <p className="mt-5 rounded-3xl border border-dashed border-input p-6 text-center text-[15px] text-muted-foreground">
          No reporters yet. They show up here when a public link is made for someone, or when
          someone sends a request through one.
        </p>
      ) : (
        <ul className="mt-5 divide-y divide-border overflow-hidden rounded-3xl bg-card shadow-(--shadow-card)">
          {reporters.map((r) => (
            <li
              key={r.id}
              className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
            >
              <div className="min-w-0">
                <div className="truncate text-[15px] font-medium">
                  {r.name}
                  {r.company && (
                    <span className="ml-2 font-normal text-muted-foreground">{r.company}</span>
                  )}
                </div>
                <div className="truncate text-[14px] text-muted-foreground">{r.email}</div>
                {r.lastRequest && (
                  <div className="mt-0.5 truncate text-[13px]">
                    <span className="text-muted-foreground">Latest: </span>
                    <Link href={`/requests/${r.lastRequest.id}`} className="hover:underline">
                      {r.lastRequest.title || 'Untitled request'}
                    </Link>
                    {r.lastSentAt && (
                      <span className="text-muted-foreground">
                        {' '}
                        · {day.format(new Date(r.lastSentAt))}
                      </span>
                    )}
                  </div>
                )}
              </div>
              <dl className="flex gap-5 text-right text-[14px]">
                <div>
                  <dt className="text-xs text-muted-foreground">Sent</dt>
                  <dd className="font-semibold tabular-nums">{r.sent}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Links on</dt>
                  <dd className="font-semibold tabular-nums">
                    {r.linksOn}
                    {r.links > r.linksOn && (
                      <span className="font-normal text-muted-foreground"> of {r.links}</span>
                    )}
                  </dd>
                </div>
                {/* My requests lists what came through your own links only. */}
                {r.sent > 0 && r.linkOwners.includes(me) && (
                  <Link
                    href={`/requests?reporter=${r.id}`}
                    className="self-center text-[14px] font-medium text-primary hover:underline"
                  >
                    Requests
                  </Link>
                )}
              </dl>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
