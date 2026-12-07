import type { Metadata } from 'next';

import { listFeedback } from '@/lib/feedback-server';
import { requireAdmin } from '@/lib/roles';

import { FeedbackList } from './feedback-list';

export const metadata: Metadata = { title: 'Feedback' };

export default async function FeedbackPage() {
  await requireAdmin();
  const rows = await listFeedback();
  const open = rows.filter((r) => r.status !== 'done').length;

  return (
    <main className="mx-auto max-w-4xl px-4 pt-10 pb-24 sm:px-6">
      <h1 className="text-[34px] leading-tight font-semibold sm:text-[40px]">Feedback</h1>
      <p className="mt-2 max-w-2xl text-[17px] text-muted-foreground">
        Everything sent from the Feedback button, with the page it came from, the reporter’s browser
        and any screenshots or video.
        {rows.length > 0 && (
          <>
            {' '}
            <span className="font-medium text-foreground">{open} open</span> of {rows.length}.
          </>
        )}
      </p>
      <FeedbackList rows={rows} />
    </main>
  );
}
