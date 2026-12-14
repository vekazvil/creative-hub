import type { Metadata } from 'next';

import { getAllowedDomains } from '@/lib/email-domains';
import { requireAdmin } from '@/lib/roles';

import { DomainsEditor } from './editor';

export const metadata: Metadata = { title: 'Email domains' };

const when = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'America/Chicago',
});

export default async function EmailDomainsPage() {
  await requireAdmin();
  const { domains, source, updatedBy, updatedAt } = await getAllowedDomains();

  return (
    <main className="mx-auto max-w-3xl px-4 pt-10 pb-24 sm:px-6">
      <h1 className="text-[34px] leading-tight font-semibold sm:text-[40px]">Email domains</h1>
      <p className="mt-2 max-w-2xl text-[17px] text-muted-foreground">
        Only people with an email address on these domains can create an account, or get the access
        key for the pages that work without one (shared request links and request status). People
        who already have an account keep signing in when their domain is removed.
      </p>
      <p className="mt-3 text-[13px] text-muted-foreground">
        {source === 'admin' && updatedBy && updatedAt
          ? `Last changed by ${updatedBy} on ${when.format(updatedAt)}.`
          : domains.length
            ? 'This list comes from the server settings until you save it here.'
            : 'No list is set on the server, so anyone can sign up until you save one here.'}
      </p>
      <DomainsEditor initial={domains} />
    </main>
  );
}
