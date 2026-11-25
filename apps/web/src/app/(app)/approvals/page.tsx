import { formatDate } from '@creative-hub/core';
import type { Metadata } from 'next';

import { canApprove, listPendingApprovals, urgentApprovers } from '@/lib/approvals';
import { requireSession } from '@/lib/session';

import { ApprovalCard } from './approval-card';

export const metadata: Metadata = { title: 'To approve' };

/** Urgent requests (deadline under 5 working days) wait here for the PM or creative manager. */
export default async function ApprovalsPage() {
  const { user } = await requireSession();
  const allowed = canApprove(user.email);
  const pending = await listPendingApprovals();
  const demo = urgentApprovers().length === 0;

  return (
    <main className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <h1 className="text-[34px] leading-tight font-semibold">To approve</h1>
      <p className="mt-1 text-[17px] text-muted-foreground">
        Urgent requests: the deadline is under 5 working days, so the PM or creative manager
        approves before the creative team starts. Approved requests go on to Monday right away.
      </p>
      {demo && (
        <p className="mt-3 rounded-2xl bg-[#fff1df] px-4 py-2.5 text-sm text-[#8a4b00] dark:bg-[#3a2a12] dark:text-[#ffb35c]">
          Demo: anyone signed in can approve. Set who approves (e.g. Ana and Nabor) before going
          live.
        </p>
      )}
      {!allowed && (
        <p className="mt-3 text-sm text-muted-foreground">
          You can see these requests, but only the PM or creative manager can decide.
        </p>
      )}

      {pending.length === 0 ? (
        <div className="mt-8 rounded-3xl bg-card px-6 py-16 text-center shadow-(--shadow-card)">
          <p className="text-[17px] font-semibold">Nothing waiting</p>
          <p className="mt-1 text-[15px] text-muted-foreground">
            Urgent requests show up here as soon as they’re sent.
          </p>
        </div>
      ) : (
        <ul className="mt-8 space-y-4">
          {pending.map((p) => (
            <li key={p.id}>
              <ApprovalCard
                request={{
                  id: p.id,
                  title: p.title,
                  meta: [p.typeName, p.brand].filter(Boolean).join(' · '),
                  requester: p.requester,
                  sent: p.sentAt ? formatDate(p.sentAt.toISOString().slice(0, 10)) : null,
                  deadline: p.finalFilesOn ? formatDate(p.finalFilesOn) : null,
                  firstDraft: p.firstDraftOn ? formatDate(p.firstDraftOn) : null,
                  workingDays: p.workingDays,
                  brief: p.brief,
                }}
                allowed={allowed}
              />
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
