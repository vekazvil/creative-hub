import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { ReviewView } from '@/components/request/review-view';
import { REQUEST_STEPS } from '@/components/request/steps';
import { getApprovers } from '@/lib/approvers';
import { startLaterOn } from '@/lib/flags';
import { isAdmin } from '@/lib/roles';
import { getBrands } from '@/lib/brands';
import { integrationsOn } from '@creative-hub/jobs';

import { getOwnRequest } from '@/lib/requests/data';
import { getPmReview, getReviewAssist } from '@/lib/requests/review-assist';
import { requireSession } from '@/lib/session';

import {
  acceptSuggestedWording,
  answerPmQuestionsAction,
  confirmFilledAnswers,
} from '../../actions';
import { SendBar } from './send-bar';

export const metadata: Metadata = { title: 'Check and send' };

export default async function ReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user } = await requireSession();
  const own = await getOwnRequest(id, user.email);
  const { request, type, mode, data } = own;
  if (request.status !== 'draft') redirect(`/requests/${id}`);
  const admin = await isAdmin(user.email);

  return (
    <ReviewView
      request={request}
      type={type}
      mode={mode}
      data={data}
      requester={user.name}
      brands={await getBrands()}
      approvers={await getApprovers()}
      steps={REQUEST_STEPS(id)}
      stepIndex={2}
      editHref={`/requests/${id}`}
      startLater={startLaterOn()}
      sendBar={(missing, urgent, unchecked, pmOpen) => (
        <SendBar
          id={id}
          missing={missing}
          urgent={urgent}
          skipsApproval={admin}
          unchecked={unchecked}
          pmOpen={pmOpen}
        />
      )}
      pm={getPmReview(own, user.email, user.name)}
      answerPm={answerPmQuestionsAction.bind(null, id)}
      assist={getReviewAssist(own, user.email, user.name)}
      confirmFilled={confirmFilledAnswers.bind(null, id)}
      acceptWording={acceptSuggestedWording.bind(null, id)}
      integrations={integrationsOn()}
    />
  );
}
