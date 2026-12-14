import type { Metadata } from 'next';

import { hubLead, hubPage, hubTitle } from '@/components/app/hub-field';
import { listActiveApprovers } from '@/lib/approvers';
import { listReporters } from '@/lib/public-links';
import { listAccounts, requireAdmin, rolesNotSetUp } from '@/lib/roles';
import { getWorkflowPeople } from '@/lib/outbound-emails';
import { cn } from '@/lib/utils';

import { Accounts } from './accounts';
import { ApproversBoard } from './people';
import { WorkflowPeopleCard } from './workflow-people';
import { Reporters } from './reporters';

export const metadata: Metadata = { title: 'Approvers' };

export default async function ApproversPage() {
  const { user } = await requireAdmin();
  const [people, accounts, open, reporters, workflow] = await Promise.all([
    listActiveApprovers(),
    listAccounts(),
    rolesNotSetUp(),
    listReporters(),
    getWorkflowPeople(),
  ]);

  return (
    <main className={hubPage}>
      <div>
        <h1 className={cn(hubTitle, 'text-[44px] sm:text-[64px]')}>Approvers</h1>
        <p className={hubLead}>
          The people a request can name as the person involved. Removing someone keeps their name on
          requests that already have it.
        </p>
      </div>
      <ApproversBoard
        people={people.map((p) => ({ id: p.id, name: p.name, email: p.email, title: p.title }))}
      />
      <WorkflowPeopleCard initial={workflow} />
      <Accounts accounts={accounts} me={user.email} open={open} />
      <Reporters
        me={user.email}
        reporters={reporters.map((r) => ({
          ...r,
          lastSentAt: r.lastSentAt ? new Date(r.lastSentAt).toISOString() : null,
        }))}
      />
    </main>
  );
}
