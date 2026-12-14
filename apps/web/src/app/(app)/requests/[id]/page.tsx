import type { Metadata } from 'next';

import { RequestDetail } from '@/components/request/request-detail';
import { RequestForm } from '@/components/request/request-form';
import { getApprovers } from '@/lib/approvers';
import { getBrands } from '@/lib/brands';
import { formAssistAvailable, formAssistHistory } from '@/lib/form-assist';
import { withMerchCatalog } from '@/lib/merch-catalog';
import { freshPastWork, getTimingFor } from '@/lib/past-work';
import { canSeeProject, itemOfRequest } from '@/lib/project-chats';
import { freshSkus, getSkuProducts } from '@/lib/skus';
import { getOwnRequest } from '@/lib/requests/data';
import { startLaterOn } from '@/lib/flags';
import { isAdmin } from '@/lib/roles';
import { requireSession } from '@/lib/session';

import { askAboutRequest, assistForm, decideStartDatesAction, fillStartInfo } from '../actions';

export const metadata: Metadata = { title: 'Request' };

export default async function RequestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // The board copy behind suggested dates and past work; refreshed in the background.
  await Promise.all([freshPastWork(), freshSkus()]);
  const { user } = await requireSession();
  const { request, type, mode, data } = await getOwnRequest(id, user.email);

  if (request.status === 'draft') {
    return (
      <RequestForm
        requestId={id}
        type={type}
        timing={await getTimingFor(type, data)}
        mode={mode}
        initial={await withMerchCatalog(id, type.id, data)}
        requester={user.name}
        skipsApproval={await isAdmin(user.email)}
        startLater={startLaterOn()}
        brands={await getBrands()}
        approvers={await getApprovers()}
        skus={await getSkuProducts()}
        assist={
          formAssistAvailable(type)
            ? { send: assistForm.bind(null, id), ...(await formAssistHistory(id, user.email)) }
            : undefined
        }
      />
    );
  }

  // Its project in the Chat tab, once the Monday item exists and the person may see it.
  const itemId = await itemOfRequest(id);
  const projectChatHref =
    itemId && (await canSeeProject({ email: user.email, name: user.name }, itemId))
      ? `/chat/p/${itemId}`
      : undefined;

  return (
    <RequestDetail
      request={request}
      type={type}
      mode={mode}
      data={data}
      viewerEmail={user.email}
      ask={askAboutRequest.bind(null, id)}
      back={{ href: '/requests', label: 'My requests' }}
      startHref="/requests/new"
      projectChatHref={projectChatHref}
      startInfo={{
        viewerName: user.name,
        fill: fillStartInfo.bind(null, id),
        decide: decideStartDatesAction.bind(null, id),
      }}
    />
  );
}
