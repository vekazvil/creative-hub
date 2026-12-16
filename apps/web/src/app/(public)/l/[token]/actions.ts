'use server';

import {
  CUSTOM_TYPE_ID,
  fallbackGeneratedForm,
  generatedFormSchema,
  generateFormInstructions,
  REQUEST_MODES,
  type GeneratedForm,
  type RequestFormData,
  withRemovedFields,
} from '@creative-hub/core';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { z } from 'zod';

import { getAiClient, logAiCall } from '@/lib/ai';
import { checkCode, getGuestEmail, requestSendCode, signInGuest } from '@/lib/guest';
import { teamBrandCode } from '@/lib/past-work';
import {
  formAssistSchema,
  publicAssistOwner,
  runFormAssist,
  type FormAssistInput,
  type FormAssistResult,
} from '@/lib/form-assist';
import { getActiveLink, rememberSender } from '@/lib/public-links';
import { formDataSchema, getPublicRequest, PUBLIC_SENDER_EMAIL } from '@/lib/requests/data';
import { insertDraft, submitDraft, writeDraft } from '@/lib/requests/mutations';
import { acceptRewrites, answerPm, confirmFilled } from '@/lib/requests/review-assist';
import { revalidatePath } from 'next/cache';

/*
 * Actions behind a public link (/l/<token>). No sign-in: the link must exist and be on, and
 * requests are sent as a mock guest (PUBLIC_SENDER_EMAIL) until we decide how outside people
 * identify themselves. The link's owner sees every request that came through it.
 */

const VIA = 'public_link';

const createSchema = z.object({
  typeId: z.string(),
  mode: z.enum(REQUEST_MODES),
});

/** "Use one of our forms": a draft of the picked type. */
export async function createPublicDraft(token: string, input: z.infer<typeof createSchema>) {
  const link = await getActiveLink(token);
  const { typeId, mode } = createSchema.parse(input);
  const id = await insertDraft({
    email: PUBLIC_SENDER_EMAIL,
    typeId,
    mode,
    via: VIA,
    publicLinkId: link.id,
  });
  redirect(`/l/${token}/r/${id}`);
}

// The AI call is open to anyone with the link: a few per visitor per 10 minutes.
const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 8;
const recent = new Map<string, number[]>();

async function allowAiCall(): Promise<boolean> {
  const h = await headers();
  const ip = h.get('x-forwarded-for')?.split(',')[0]?.trim() || h.get('x-real-ip') || 'unknown';
  const now = Date.now();
  const calls = (recent.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  if (calls.length >= MAX_PER_WINDOW) return false;
  calls.push(now);
  recent.set(ip, calls);
  return true;
}

const describeSchema = z.string().trim().min(20).max(6000);

export type BuildFormResult = { ok: false; error: string };

/**
 * "Let AI build the form": the model writes the questions for what was described, then the
 * requester goes straight to that form, with the description kept as their notes.
 */
export async function buildFormWithAi(
  token: string,
  description: string,
): Promise<BuildFormResult> {
  const link = await getActiveLink(token);
  const parsed = describeSchema.safeParse(description);
  if (!parsed.success) {
    return {
      ok: false,
      error: 'Tell us a bit more: what gets made, for whom and where it will be used.',
    };
  }
  if (!(await allowAiCall())) {
    return {
      ok: false,
      error: 'That’s a lot of forms in a short time. Try again in a few minutes.',
    };
  }

  let form: GeneratedForm;
  const ai = getAiClient();
  if (ai.isFake) {
    form = fallbackGeneratedForm(parsed.data);
  } else {
    try {
      const res = await ai.structured({
        name: 'generated_form',
        instructions: generateFormInstructions(),
        messages: [{ role: 'user', content: parsed.data }],
        schema: generatedFormSchema,
      });
      await logAiCall(res.usage, PUBLIC_SENDER_EMAIL, 'generate_form');
      form = res.data;
    } catch (err) {
      console.error('generate_form failed', err);
      return { ok: false, error: 'The assistant didn’t answer. Try again in a moment.' };
    }
  }

  const id = await insertDraft({
    email: PUBLIC_SENDER_EMAIL,
    typeId: CUSTOM_TYPE_ID,
    mode: 'new',
    notes: parsed.data,
    via: VIA,
    form,
    publicLinkId: link.id,
  });
  redirect(`/l/${token}/r/${id}`);
}

/** Autosave. The generated form stays as stored; the client can only remove its questions. */
export async function savePublicDraft(token: string, id: string, data: RequestFormData) {
  const link = await getActiveLink(token);
  const parsed = formDataSchema.parse(data) as RequestFormData;
  const { request, data: stored } = await getPublicRequest(link.id, id);
  if (request.status !== 'draft') return { ok: false as const, reason: 'not_draft' };
  await writeDraft(id, {
    ...parsed,
    form:
      stored.form &&
      withRemovedFields(stored.form, parsed.form ? parsed.form.removed : stored.form.removed),
    assist: stored.assist,
    pm: stored.pm,
    merch: stored.merch,
  });
  return { ok: true as const, savedAt: new Date().toISOString() };
}

export async function confirmPublicFilledAnswers(token: string, id: string, fieldIds: string[]) {
  const link = await getActiveLink(token);
  await confirmFilled(await getPublicRequest(link.id, id), fieldIds);
  revalidatePath(`/l/${token}/r/${id}/review`);
}

export async function answerPublicPmQuestions(
  token: string,
  id: string,
  answers: Record<string, string>,
) {
  const link = await getActiveLink(token);
  await answerPm(await getPublicRequest(link.id, id), answers);
  revalidatePath(`/l/${token}/r/${id}/review`);
}

export async function acceptPublicSuggestedWording(token: string, id: string, fieldIds: string[]) {
  const link = await getActiveLink(token);
  await acceptRewrites(await getPublicRequest(link.id, id), fieldIds);
  revalidatePath(`/l/${token}/r/${id}/review`);
}

const contactSchema = z.object({
  name: z.string().trim().min(1).max(200),
  email: z.email().trim().toLowerCase().max(320),
});

/**
 * Step 1 of sending through a public link: a code to the sender's email. Nothing is sent to
 * the creative team until the code comes back.
 */
export async function sendPublicSubmitCode(token: string, id: string, contact: unknown) {
  const link = await getActiveLink(token);
  const r = await getPublicRequest(link.id, id);
  if (r.request.status !== 'draft') redirect(`/l/${token}/r/${id}`);
  const who = contactSchema.safeParse(contact);
  if (!who.success) return { ok: false as const, error: 'Add your name and a valid email.' };
  // Already confirmed on this browser (the access key, or an earlier request): no new code.
  if ((await getGuestEmail()) === who.data.email)
    return { ok: true as const, confirmed: true as const };
  return requestSendCode(who.data.email);
}

/**
 * Step 2: with the right code the email is confirmed, so the request is sent (and goes on to
 * Monday). The email becomes the requester, and the browser is signed in to follow it on /track.
 */
export async function submitPublicRequest(
  token: string,
  id: string,
  contact?: unknown,
  code?: string,
) {
  const link = await getActiveLink(token);
  const r = await getPublicRequest(link.id, id);
  if (r.request.status !== 'draft') redirect(`/l/${token}/r/${id}`);
  const who = contactSchema.safeParse(contact);
  if (!who.success) return { ok: false as const, missing: [], contact: true as const };
  const confirmed = (await getGuestEmail()) === who.data.email;
  if (!confirmed && !(await checkCode(who.data.email, String(code ?? ''))))
    return { ok: false as const, missing: [], badCode: true as const };
  const res = await submitDraft({ ...r, data: { ...r.data, contact: who.data } }, who.data.email, {
    requesterEmail: who.data.email,
  });
  if (!res.ok) return res;
  // Kept on People as a reporter; the request is sent whether or not this works.
  try {
    await rememberSender(link.createdByEmail, who.data);
  } catch (error) {
    console.error('[public link] sender not saved as reporter', error);
  }
  await signInGuest(who.data.email);
  redirect(`/l/${token}/r/${id}`);
}

/** Grey brand completion on a public link: the brand the team usually does this work for. */
export async function suggestPublicBrand(token: string, typeId: string) {
  await getActiveLink(token);
  const id = z.string().max(40).parse(typeId);
  return teamBrandCode(id);
}

/**
 * The assistant on top of a public link's form. There is no account: the conversation belongs
 * to the draft (its id is unguessable and the link must be on).
 */
export async function assistPublicForm(
  token: string,
  id: string,
  text: string,
  form: Omit<FormAssistInput, 'text'>,
): Promise<FormAssistResult> {
  const link = await getActiveLink(token);
  const { request, type, mode, data } = await getPublicRequest(link.id, id);
  if (request.status !== 'draft') return { ok: false, error: 'This request was already sent.' };
  const parsed = formAssistSchema.safeParse({ ...form, text });
  if (!parsed.success) return { ok: false, error: 'Write a message first.' };
  return runFormAssist({
    requestId: id,
    ownerEmail: publicAssistOwner(id),
    user: { email: PUBLIC_SENDER_EMAIL, name: data.contact?.name ?? 'there' },
    type,
    mode,
    input: parsed.data,
  });
}
