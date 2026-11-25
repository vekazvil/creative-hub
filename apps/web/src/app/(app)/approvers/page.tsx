import type { Metadata } from 'next';

import { listActiveApprovers } from '@/lib/approvers';
import { requireSession } from '@/lib/session';

import { ApproversBoard } from './approvers';

export const metadata: Metadata = { title: 'Approvers' };

export default async function ApproversPage() {
  await requireSession();
  const people = await listActiveApprovers();

  return (
    <main className="mx-auto max-w-6xl px-4 pt-10 pb-24 sm:px-6">
      <h1 className="text-[34px] leading-tight font-semibold sm:text-[40px]">Approvers</h1>
      <p className="mt-2 max-w-xl text-[17px] text-muted-foreground">
        The people a request can name as approver, owner or responsible. Removing someone keeps
        their name on requests that already have it.
      </p>
      <ApproversBoard
        people={people.map((p) => ({ id: p.id, name: p.name, email: p.email, title: p.title }))}
      />
    </main>
  );
}
