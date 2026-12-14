'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { canApprove, decideApproval } from '@/lib/approvals';
import { decideEmail } from '@/lib/outbound-emails';
import { requireSession } from '@/lib/session';

const inputSchema = z.object({
  requestId: z.uuid(),
  decision: z.enum(['approved', 'rejected']),
  comment: z.string().max(2000).optional(),
});

export async function decideUrgentRequest(input: z.infer<typeof inputSchema>) {
  const { user } = await requireSession();
  if (!canApprove(user.email))
    return { ok: false as const, error: 'You can’t approve urgent requests.' };
  const parsed = inputSchema.parse(input);
  if (parsed.decision === 'rejected' && !parsed.comment?.trim())
    return { ok: false as const, error: 'Say why, so the requester knows what to change.' };
  const done = await decideApproval({ ...parsed, approverEmail: user.email });
  revalidatePath('/approvals');
  revalidatePath('/', 'layout');
  return done
    ? { ok: true as const }
    : { ok: false as const, error: 'Someone already decided on this request.' };
}

/** Approve and send, or reject, one email drafted for a project's point of contact. */
export async function decideContactEmail(input: {
  id: string;
  decision: 'send' | 'reject';
  subject: string;
  body: string;
}) {
  const { user } = await requireSession();
  const res = await decideEmail(user, input);
  revalidatePath('/approvals');
  revalidatePath('/', 'layout');
  return res;
}
