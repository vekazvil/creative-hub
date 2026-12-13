import type { Metadata } from 'next';

import { hubLead, hubPage, hubTitle } from '@/components/app/hub-field';
import { cn } from '@/lib/utils';
import { env } from '@/lib/env';
import { listPublicLinks } from '@/lib/public-links';
import { requireSession } from '@/lib/session';

import { CreateLink, LinkCard } from './links';

export const metadata: Metadata = { title: 'Public links' };

export default async function LinksPage({
  searchParams,
}: {
  searchParams: Promise<{ new?: string }>;
}) {
  const { user } = await requireSession();
  const { new: fresh } = await searchParams;
  const links = await listPublicLinks(user.email);
  const origin = env().BETTER_AUTH_URL.replace(/\/$/, '');

  return (
    <main className={hubPage}>
      <div>
        <h1 className={cn(hubTitle, 'text-[40px] sm:text-[56px]')}>Public links</h1>
        <p className={hubLead}>
          Make a link for a reporter, someone outside Creative Hub. They send requests through it
          without an account. What comes in shows up here and in My requests, with their name.
        </p>
      </div>

      <CreateLink focus={fresh === '1'} />

      {links.length === 0 ? (
        <p className="rounded-[18px] bg-white p-10 text-center text-[15px] text-subtle">
          No links yet. Create one above and share it.
        </p>
      ) : (
        <ul className="flex flex-col gap-5">
          {links.map((l) => (
            <li key={l.id}>
              <LinkCard
                link={{
                  id: l.id,
                  label: l.label,
                  reporter: l.reporterEmail
                    ? {
                        name: l.reporterName ?? l.reporterEmail,
                        email: l.reporterEmail,
                        company: l.reporterCompany,
                      }
                    : null,
                  url: `${origin}/l/${l.token}`,
                  active: !l.revokedAt,
                  createdAt: l.createdAt.toISOString(),
                  started: l.started,
                  sent: l.sent,
                  requests: l.requests.map((r) => ({
                    ...r,
                    updatedAt: r.updatedAt.toISOString(),
                  })),
                }}
              />
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
