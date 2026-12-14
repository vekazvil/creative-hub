import { formatDate } from '@creative-hub/core';
import type { Metadata } from 'next';

import { canApprove, listPendingApprovals, urgentApprovers } from '@/lib/approvals';
import { agentEmailsOn } from '@/lib/flags';
import { listEmailDrafts } from '@/lib/outbound-emails';
import { requireSession } from '@/lib/session';

import { ApprovalCard } from './approval-card';
import { EmailCard } from './email-card';

export const metadata: Metadata = { title: 'To approve' };

/** Urgent requests (deadline under 5 working days) wait here for the PM or creative manager. */
export default async function ApprovalsPage() {
  const { user } = await requireSession();
  const allowed = canApprove(user.email);
  const pending = await listPendingApprovals();
  const demo = urgentApprovers().length === 0;
  // Emails to outside contacts that wait for this person (their projects').
  const emails = agentEmailsOn() ? await listEmailDrafts(user.email) : [];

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

      {emails.length > 0 && (
        <section aria-labelledby="emails" className="mt-14 scroll-mt-24" id="emails">
          <h2 className="text-[24px] leading-tight font-semibold">Emails to send</h2>
          <p className="mt-1 text-[17px] text-muted-foreground">
            The assistant drafted these for the contacts of your projects. Nothing is sent until you
            approve it.
          </p>
          <ul className="mt-6 space-y-4">
            {emails.map((e) => (
              <li key={e.id}>
                <EmailCard
                  email={{
                    id: e.id,
                    requestId: e.requestId,
                    requestTitle: e.requestTitle,
                    toEmail: e.toEmail,
                    toName: e.toName,
                    subject: e.subject,
                    body: e.body,
                    failed: e.status !== 'draft',
                  }}
                />
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
