'use server';

import {
  fallbackStartRoute,
  fallbackTypeSuggestion,
  getWorkType,
  normalizeTypeSuggestion,
  startRouteInstructions,
  startRouteSchema,
  typeSuggestionInstructions,
  typeSuggestionSchema,
  type StartRoute,
  type TypeSuggestionResult,
  REQUEST_MODES,
  type RequestFormData,
  withRemovedFields,
} from '@creative-hub/core';
import { schema } from '@creative-hub/db';
import { eq } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';

import { getAiClient, logAiCall } from '@/lib/ai';
import { getDb } from '@/lib/db';
import {
  formAssistSchema,
  runFormAssist,
  type FormAssistInput,
  type FormAssistResult,
} from '@/lib/form-assist';
import { findPastWork, likelyBrandCode } from '@/lib/past-work';
import { formDataSchema, getOwnRequest } from '@/lib/requests/data';
import { insertDraft, submitDraft, writeDraft } from '@/lib/requests/mutations';
import { acceptRewrites, answerPm, confirmFilled } from '@/lib/requests/review-assist';
import { askStatus } from '@/lib/requests/status';
import { startLaterOn } from '@/lib/flags';
import { decideStartDates, saveStartAnswers } from '@/lib/start-info';
import { isAdmin } from '@/lib/roles';
import { requireSession } from '@/lib/session';

const { requests, events } = schema;

const createSchema = z.object({
  typeId: z.string(),
  mode: z.enum(REQUEST_MODES),
  notes: z.string().max(20_000).optional(),
});

export async function createDraft(input: z.infer<typeof createSchema>) {
  const { user } = await requireSession();
  const { typeId, mode, notes } = createSchema.parse(input);
  const id = await insertDraft({ email: user.email, typeId, mode, notes });
  redirect(`/requests/${id}`);
}

export type DescribeResult = { ok: false; error: string };

/**
 * "Not sure where to start?" on the home page: reads a free description and takes the
 * requester to the right place — a form of the right type (with the text kept as notes),
 * the list of request types, their requests, or the chat with the text as the first message.
 */
export async function routeDescription(text: string): Promise<DescribeResult> {
  const { user } = await requireSession();
  const description = z.string().trim().min(3).max(6000).safeParse(text);
  if (!description.success) return { ok: false, error: 'Tell us a bit more about what you need.' };

  let route: StartRoute | undefined;
  const ai = getAiClient();
  if (!ai.isFake) {
    try {
      const res = await ai.structured({
        name: 'start_route',
        instructions: startRouteInstructions(),
        messages: [{ role: 'user', content: description.data }],
        schema: startRouteSchema,
      });
      await logAiCall(res.usage, user.email, 'start_route');
      route = res.data;
    } catch (err) {
      console.error('start_route failed', err);
    }
  }
  route ??= fallbackStartRoute(description.data);

  if (route.destination === 'my_requests') redirect('/requests');
  if (route.destination === 'pick_type') redirect('/requests/new');
  if (route.destination === 'form' && route.workType && getWorkType(route.workType)) {
    const id = await insertDraft({
      email: user.email,
      typeId: route.workType,
      mode: route.mode,
      notes: description.data,
      via: 'describe',
    });
    redirect(`/requests/${id}`);
  }
  redirect(`/chat?q=${encodeURIComponent(description.data)}`);
}

const suggestSchema = z.object({
  notes: z.string().trim().min(8).max(6000),
  /** The model's question and the requester's answer, on the second round. */
  followUp: z
    .object({ question: z.string().max(1000), answer: z.string().trim().min(1).max(2000) })
    .optional(),
});

export type SuggestTypeResult =
  { ok: true; suggestion: TypeSuggestionResult; demo: boolean } | { ok: false; error: string };

/**
 * "Suggest a type" on the new request page: the model reads the notes and picks the form, names
 * alternatives when two could fit, or asks one question when it cannot tell. Without a key the
 * keyword matcher answers.
 */
export async function suggestRequestType(
  input: z.infer<typeof suggestSchema>,
): Promise<SuggestTypeResult> {
  const { user } = await requireSession();
  const parsed = suggestSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: 'Tell us a bit more about what you need.' };
  const { notes, followUp } = parsed.data;

  const ai = getAiClient();
  if (ai.isFake) {
    const text = followUp ? `${notes}\n${followUp.answer}` : notes;
    return { ok: true, suggestion: fallbackTypeSuggestion(text), demo: true };
  }

  const messages: { role: 'user' | 'assistant'; content: string }[] = [
    { role: 'user', content: notes },
  ];
  if (followUp) {
    messages.push(
      { role: 'assistant', content: followUp.question },
      { role: 'user', content: followUp.answer },
    );
  }
  try {
    const res = await ai.structured({
      name: 'type_suggestion',
      instructions: typeSuggestionInstructions(!!followUp),
      messages,
      schema: typeSuggestionSchema,
    });
    await logAiCall(res.usage, user.email, 'type_suggestion');
    return { ok: true, suggestion: normalizeTypeSuggestion(res.data), demo: false };
  } catch (err) {
    console.error('type_suggestion failed', err);
    return { ok: false, error: 'The assistant didn’t answer. Pick a type below or try again.' };
  }
}

/** "Done before" cards on What do you need?: past work of this type from the team's board. */
export async function pastWorkFor(input: { typeId: string; brandCode?: string }) {
  await requireSession();
  const typeId = z.string().max(40).parse(input.typeId);
  const brandCode = z.string().max(10).optional().parse(input.brandCode);
  if (!getWorkType(typeId)) return { cards: [], total: 0 };
  return findPastWork(typeId, brandCode);
}

/** The brand to suggest as a completion ("sell sheet" → "for La Costeña"). */
export async function suggestBrandFor(typeId: string) {
  const { user } = await requireSession();
  const id = z.string().max(40).parse(typeId);
  // '*': any kind of work, when the notes end with "for".
  if (id !== '*' && !getWorkType(id)) return null;
  return likelyBrandCode(user.email, id);
}

/** Autosave. The generated form stays as stored; the client can only remove its questions. */
export async function saveDraft(id: string, data: RequestFormData) {
  const { user } = await requireSession();
  const parsed = formDataSchema.parse(data) as RequestFormData;
  const { request, data: stored } = await getOwnRequest(id, user.email);
  if (request.status !== 'draft') return { ok: false as const, reason: 'not_draft' };
  await writeDraft(id, {
    ...parsed,
    form:
      stored.form &&
      withRemovedFields(stored.form, parsed.form ? parsed.form.removed : stored.form.removed),
    // The agent's read and the merch list are written by the server only.
    assist: stored.assist,
    pm: stored.pm,
    merch: stored.merch,
  });
  return { ok: true as const, savedAt: new Date().toISOString() };
}

/** "Check and send": the requester confirms the answers that were filled in for them. */
export async function confirmFilledAnswers(id: string, fieldIds: string[]) {
  const { user } = await requireSession();
  await confirmFilled(await getOwnRequest(id, user.email), fieldIds);
  revalidatePath(`/requests/${id}/review`);
}

/** "Check and send": answers to the PM agent's questions. */
export async function answerPmQuestionsAction(id: string, answers: Record<string, string>) {
  const { user } = await requireSession();
  await answerPm(await getOwnRequest(id, user.email), answers);
  revalidatePath(`/requests/${id}/review`);
}

/** "Check and send": take the agent's wording for the chosen answers. */
export async function acceptSuggestedWording(id: string, fieldIds: string[]) {
  const { user } = await requireSession();
  await acceptRewrites(await getOwnRequest(id, user.email), fieldIds);
  revalidatePath(`/requests/${id}/review`);
}

export async function submitRequest(id: string) {
  const { user } = await requireSession();
  const own = await getOwnRequest(id, user.email);
  if (own.request.status !== 'draft') redirect(`/requests/${id}`);
  // An admin's own request does not wait for approval, however short the notice.
  const res = await submitDraft(own, user.email, {
    skipApproval: await isAdmin(user.email),
    startLater: startLaterOn(),
  });
  if (!res.ok) return res;
  revalidatePath('/requests');
  redirect(`/requests/${id}`);
}

export async function deleteDraft(id: string) {
  const { user } = await requireSession();
  const { request } = await getOwnRequest(id, user.email);
  if (request.status !== 'draft') return;
  await getDb().transaction(async (tx) => {
    await tx.update(requests).set({ status: 'cancelled' }).where(eq(requests.id, id));
    await tx.insert(events).values({
      requestId: id,
      actorEmail: user.email,
      type: 'request.transition',
      fromStatus: 'draft',
      toStatus: 'cancelled',
    });
  });
  revalidatePath('/requests');
  redirect('/requests');
}

/** A question in the chat of one sent request. Only someone who may see the request can ask. */
export async function askAboutRequest(requestId: string, question: string) {
  const { user } = await requireSession();
  const id = z.uuid().safeParse(requestId);
  if (!id.success) return { ok: false as const, error: 'This request was not found.' };
  const q = z.string().trim().min(1).max(2000).safeParse(question);
  if (!q.success) return { ok: false as const, error: 'Ask a question first.' };
  await getOwnRequest(id.data, user.email);
  return askStatus(user.email, q.data, id.data);
}

/** The assistant on top of the form: one message, the fields it fills come back as changes. */
export async function assistForm(
  id: string,
  text: string,
  form: Omit<FormAssistInput, 'text'>,
): Promise<FormAssistResult> {
  const { user } = await requireSession();
  const own = await getOwnRequest(id, user.email);
  if (own.request.status !== 'draft') return { ok: false, error: 'This request was already sent.' };
  const parsed = formAssistSchema.safeParse({ ...form, text });
  if (!parsed.success) return { ok: false, error: 'Write a message first.' };
  return runFormAssist({
    requestId: id,
    ownerEmail: user.email,
    user,
    type: own.type,
    mode: own.mode,
    input: parsed.data,
  });
}

/** The requester adds details that were missing when the request was sent. */
export async function fillStartInfo(id: string, input: unknown) {
  const { user } = await requireSession();
  const res = await saveStartAnswers(await getOwnRequest(id, user.email), user, input);
  revalidatePath(`/requests/${id}`);
  return res.ok ? { ok: true as const } : res;
}

/** The project manager uses or declines the dates suggested once the info was complete. */
export async function decideStartDatesAction(id: string, accept: boolean) {
  const { user } = await requireSession();
  const res = await decideStartDates(await getOwnRequest(id, user.email), user, accept === true);
  revalidatePath(`/requests/${id}`);
  revalidatePath('/requests');
  return res;
}
