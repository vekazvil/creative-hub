import { CUSTOM_TYPE_ID } from '@creative-hub/core';
import { integrationsOn } from '@creative-hub/jobs';
import { CheckCircle2, Clock } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';

import { RequestForm } from '@/components/request/request-form';
import { RequestPlaces } from '@/components/request/request-places';
import { PUBLIC_STEPS } from '@/components/request/steps';
import { Button } from '@/components/ui/button';
import { getApprovers } from '@/lib/approvers';
import { getBrands } from '@/lib/brands';
import { formAssistAvailable, formAssistHistory, publicAssistOwner } from '@/lib/form-assist';
import { withMerchCatalog } from '@/lib/merch-catalog';
import { freshPastWork, getTimingFor } from '@/lib/past-work';
import { freshSkus, getSkuProducts } from '@/lib/skus';
import { getActiveLink } from '@/lib/public-links';
import { env } from '@/lib/env';
import { getPublicRequest, getRequestPlaces, PUBLIC_SENDER_NAME } from '@/lib/requests/data';

import { assistPublicForm, savePublicDraft } from '../../actions';

export const metadata: Metadata = { title: 'Request' };

export default async function PublicRequestPage({
  params,
}: {
  params: Promise<{ token: string; id: string }>;
}) {
  const { token, id } = await params;
  // The board copy behind suggested dates and past work; refreshed in the background.
  await Promise.all([freshPastWork(), freshSkus()]);
  const link = await getActiveLink(token);
  const base = `/l/${token}`;
  const { request, type, mode, data } = await getPublicRequest(link.id, id);
  const path = type.id === CUSTOM_TYPE_ID ? 'ai' : 'forms';

  if (request.status === 'draft') {
    return (
      <RequestForm
        requestId={id}
        uploadUrl={`/api/requests/${id}/uploads?token=${encodeURIComponent(token)}`}
        type={type}
        timing={await getTimingFor(type, data)}
        mode={mode}
        initial={await withMerchCatalog(id, type.id, data)}
        requester={PUBLIC_SENDER_NAME}
        requesterHint="Sent through a shared link. The person who shared it gets your request."
        brands={await getBrands()}
        approvers={await getApprovers()}
        skus={await getSkuProducts()}
        save={savePublicDraft.bind(null, token, id)}
        steps={PUBLIC_STEPS(base, { path, id })}
        stepIndex={2}
        reviewHref={`${base}/r/${id}/review`}
        changeTypeHref={`${base}/${path}`}
        assist={
          formAssistAvailable(type)
            ? {
                send: assistPublicForm.bind(null, token, id),
                voiceEndpoint: `/api/voice?token=${encodeURIComponent(token)}&request=${id}`,
                ...(await formAssistHistory(id, publicAssistOwner(id))),
              }
            : undefined
        }
      />
    );
  }

  const waiting = request.status === 'pending_approval';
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
          {waiting ? 'Sent, waiting for approval' : 'Request sent'}
        </h1>
        <p className="mt-2 text-[17px] text-muted-foreground">
          {waiting
            ? 'The deadline is under 5 working days, so the PM or creative manager approves it before the creative team starts.'
            : 'The creative team has your brief.'}
        </p>
        <dl className="mt-8 divide-y divide-border rounded-2xl border border-border">
          {[
            ['Title', request.title ?? 'Untitled'],
            ['Type', `${type.name}${mode === 'update' ? ' · update' : ''}`],
            ...(data.contact ? [['Sent by', `${data.contact.name} (${data.contact.email})`]] : []),
          ].map(([k, v]) => (
            <div key={k} className="flex items-center justify-between gap-4 px-4 py-3 text-[15px]">
              <dt className="text-muted-foreground">{k}</dt>
              <dd className="text-right font-medium">{v}</dd>
            </div>
          ))}
        </dl>
        <RequestPlaces
          places={places}
          waiting={waiting}
          integrations={integrationsOn()}
          slackWanted={data.slackChannel !== false}
        />
        <p className="mt-6 text-sm text-muted-foreground">
          Follow it any time: sign in with your email and a code, and ask where it is.
        </p>
        <div className="mt-8 flex flex-wrap gap-2">
          <Button asChild>
            <Link
              href={
                data.contact ? `/track?email=${encodeURIComponent(data.contact.email)}` : '/track'
              }
            >
              Follow this request
            </Link>
          </Button>
          <Button asChild variant="secondary">
            <Link href={base}>Start another request</Link>
          </Button>
        </div>
      </div>
    </main>
  );
}
