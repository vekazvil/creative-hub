import type { Metadata } from 'next';

import { listActiveApprovers } from '@/lib/approvers';
import { listAccounts, requireAdmin, rolesNotSetUp } from '@/lib/roles';

import { Accounts } from './accounts';
import { ApproversBoard } from './people';

export const metadata: Metadata = { title: 'People' };

export default async function ApproversPage() {
  const { user } = await requireAdmin();
  const [people, accounts, open] = await Promise.all([
    listActiveApprovers(),
    listAccounts(),
    rolesNotSetUp(),
  ]);

  return (
    <main className="mx-auto max-w-6xl px-4 pt-10 pb-24 sm:px-6">
      <h1 className="text-[34px] leading-tight font-semibold sm:text-[40px]">People</h1>
      <p className="mt-2 max-w-xl text-[17px] text-muted-foreground">
        The people a request can name as the person involved. Removing someone keeps their name on
        requests that already have it.
      </p>
      <ApproversBoard
        people={people.map((p) => ({ id: p.id, name: p.name, email: p.email, title: p.title }))}
      />
      <Accounts accounts={accounts} me={user.email} open={open} />
    </main>
  );
}
