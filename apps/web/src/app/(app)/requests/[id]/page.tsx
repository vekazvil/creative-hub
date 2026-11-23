import { CheckCircle2, Clock } from 'lucide-react';
import { integrationsOn } from '@creative-hub/jobs';
import type { Metadata } from 'next';
import Link from 'next/link';

import { RequestForm } from '@/components/request/request-form';
import { RequestPlaces } from '@/components/request/request-places';
import { StatusBadge } from '@/components/request/status-badge';
import { Button } from '@/components/ui/button';
import { getApprovers } from '@/lib/approvers';
import { getBrands } from '@/lib/brands';
import { freshPastWork, getTimingFor } from '@/lib/past-work';
import { env } from '@/lib/env';
import { latestApproval } from '@/lib/approvals';
import { getOwnRequest, getRequestPlaces } from '@/lib/requests/data';
import { requireSession } from '@/lib/session';

export const metadata: Metadata = { title: 'Request' };

export default async function RequestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // The board copy behind suggested dates and past work; refreshed in the background.
  await freshPastWork();
  const { user } = await requireSession();
  const { request, type, mode, data } = await getOwnRequest(id, user.email);

  if (request.status === 'draft') {
    return (
      <RequestForm
        requestId={id}
        type={type}
        timing={await getTimingFor(type, data)}
        mode={mode}
        initial={data}
        requester={user.name}
        brands={await getBrands()}
        approvers={await getApprovers()}
      />
    );
  }

  const waiting = request.status === 'pending_approval';
  const rejected = request.status === 'rejected';
  const decision = rejected || request.status === 'approved' ? await latestApproval(id) : null;
  const places = await getRequestPlaces(id, env().MONDAY_ACCOUNT_URL || undefined);
  return (
    <main className="mx-auto max-w-2xl px-4 py-16 sm:px-6">
      <div className="rounded-3xl bg-card p-8 shadow-(--shadow-card) sm:p-10">
        <div
          className={`flex size-14 items-center justify-center rounded-full ${waiting ? 'bg-[#fff4e5] text-[#b25000]' : 'bg-success/10 text-success'}`}
        >
          {waiting ? <Clock className="size-7" /> : <CheckCircle2 className="size-7" />}
        </div>
        <h1 className="mt-6 text-[28px] leading-tight font-semibold">
          {waiting ? 'Sent, waiting for approval' : rejected ? 'Not approved' : 'Request sent'}
        </h1>
        <p className="mt-2 text-[17px] text-muted-foreground">
          {waiting
            ? 'The deadline is under 5 working days, so the PM or creative manager approves it before the creative team starts.'
            : rejected
              ? `The PM or creative manager didn’t approve it${decision?.comment ? `: “${decision.comment}”` : '.'} Change the dates or send a new request.`
              : decision?.decision === 'approved'
                ? 'Approved by the PM or creative manager. The creative team has your brief.'
                : 'The creative team has your brief.'}
        </p>
        <dl className="mt-8 divide-y divide-border rounded-2xl border border-border">
          {[
            ['Title', request.title ?? 'Untitled'],
            ...(places.projectNumber ? [['Project number', places.projectNumber]] : []),
            ['Type', `${type.name}${mode === 'update' ? ' · update' : ''}`],
            ['Status', <StatusBadge key="s" status={request.status} />],
          ].map(([k, v]) => (
            <div
              key={String(k)}
              className="flex items-center justify-between gap-4 px-4 py-3 text-[15px]"
            >
              <dt className="text-muted-foreground">{k}</dt>
              <dd className="text-right font-medium">{v}</dd>
            </div>
          ))}
        </dl>
        <RequestPlaces
          places={places}
          waiting={waiting}
          integrations={{ ...integrationsOn(), slack: false }}
        />
        <p className="mt-3 text-sm text-muted-foreground">
          Everything you entered goes with it: the brief, your files and your reference links.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Button asChild>
            <Link href="/requests">See all my requests</Link>
          </Button>
          <Button asChild variant="secondary">
            <Link href="/requests/new">Start another request</Link>
          </Button>
        </div>
      </div>
    </main>
  );
}
