import { CUSTOM_TYPE_ID } from '@creative-hub/core';
import { integrationsOn } from '@creative-hub/jobs';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { SendBar } from '@/app/(app)/requests/[id]/review/send-bar';
import { ReviewView } from '@/components/request/review-view';
import { PUBLIC_STEPS } from '@/components/request/steps';
import { getApprovers } from '@/lib/approvers';
import { getBrands } from '@/lib/brands';
import { getGuestEmail } from '@/lib/guest';
import { getActiveLink } from '@/lib/public-links';
import { getPublicRequest, PUBLIC_SENDER_EMAIL, PUBLIC_SENDER_NAME } from '@/lib/requests/data';
import { getPmReview, getReviewAssist } from '@/lib/requests/review-assist';

import {
  acceptPublicSuggestedWording,
  answerPublicPmQuestions,
  sendPublicSubmitCode,
  confirmPublicFilledAnswers,
  submitPublicRequest,
} from '../../../actions';

export const metadata: Metadata = { title: 'Check and send' };

export default async function PublicReviewPage({
  params,
}: {
  params: Promise<{ token: string; id: string }>;
}) {
  const { token, id } = await params;
  const link = await getActiveLink(token);
  const base = `/l/${token}`;
  const r = await getPublicRequest(link.id, id);
  const { request, type, mode, data } = r;
  if (request.status !== 'draft') redirect(`${base}/r/${id}`);
  const path = type.id === CUSTOM_TYPE_ID ? 'ai' : 'forms';
  // Confirmed on this browser by the access key: the send step needs no code for it.
  const knownEmail = (await getGuestEmail()) ?? undefined;

  return (
    <ReviewView
      request={request}
      type={type}
      mode={mode}
      data={data}
      requester={PUBLIC_SENDER_NAME}
      brands={await getBrands()}
      approvers={await getApprovers()}
      steps={PUBLIC_STEPS(base, { path, id })}
      stepIndex={2}
      editHref={`${base}/r/${id}`}
      sendBar={(missing, urgent, unchecked, pmOpen) => (
        <SendBar
          id={id}
          missing={missing}
          urgent={urgent}
          unchecked={unchecked}
          pmOpen={pmOpen}
          submit={submitPublicRequest.bind(null, token)}
          backHref={`${base}/r/${id}`}
          requestCode={sendPublicSubmitCode.bind(null, token)}
          knownEmail={knownEmail}
        />
      )}
      assist={getReviewAssist(r, PUBLIC_SENDER_EMAIL, PUBLIC_SENDER_NAME)}
      pm={getPmReview(r, PUBLIC_SENDER_EMAIL, PUBLIC_SENDER_NAME)}
      answerPm={answerPublicPmQuestions.bind(null, token, id)}
      confirmFilled={confirmPublicFilledAnswers.bind(null, token, id)}
      acceptWording={acceptPublicSuggestedWording.bind(null, token, id)}
      integrations={integrationsOn()}
    />
  );
}
