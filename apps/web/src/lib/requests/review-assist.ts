import 'server-only';

import {
  answerPmQuestions,
  applyRewrites,
  briefFingerprint,
  confirmAnswers,
  normalizePmReview,
  normalizeReviewAssist,
  pmInstructions,
  pmReviewSchema,
  reviewAssistInstructions,
  reviewAssistSchema,
  type RequestFormData,
  type RequestMode,
  type PmReview,
  type ReviewAssist,
  type WorkType,
} from '@creative-hub/core';

import { getAiClient, logAiCall } from '../ai';
import { getApprovers } from '../approvers';
import { getBrands } from '../brands';
import { writeDraft, writeDraftKey } from './mutations';

interface DraftRef {
  request: { id: string; status: string };
  type: WorkType;
  mode: RequestMode;
  data: RequestFormData;
}

/**
 * The agent's read of the brief for "Check and send": a short summary and clearer wording for
 * the requester's text answers. Cached in the draft until an answer changes, so reopening the
 * page costs nothing. Without AI, or when the call fails, there is simply no read: it never
 * blocks sending.
 */
export async function getReviewAssist(
  r: DraftRef,
  actorEmail: string,
  requester: string,
): Promise<ReviewAssist | null> {
  const { request, type, mode, data } = r;
  if (data.assist?.fingerprint === briefFingerprint(type, mode, data)) return data.assist;
  const ai = getAiClient();
  if (ai.isFake || request.status !== 'draft') return null;
  try {
    const [brands, approvers] = await Promise.all([getBrands(), getApprovers()]);
    const res = await ai.structured({
      name: 'review_assist',
      instructions: reviewAssistInstructions({ type, mode, data, requester, brands, approvers }),
      messages: [{ role: 'user', content: 'Check this request before it is sent.' }],
      schema: reviewAssistSchema,
    });
    await logAiCall(res.usage, actorEmail, 'review_assist', request.id);
    const assist = normalizeReviewAssist(type, mode, data, res.data);
    await writeDraftKey(request.id, 'assist', assist);
    return assist;
  } catch (err) {
    console.error('review_assist failed', err);
    return null;
  }
}

/**
 * The PM agent's questions for "Check and send". Asked again only when the answers change;
 * what the requester already answered is kept and never asked again.
 */
export async function getPmReview(
  r: DraftRef,
  actorEmail: string,
  requester: string,
): Promise<PmReview | null> {
  const { request, type, mode, data } = r;
  if (data.pm?.fingerprint === briefFingerprint(type, mode, data)) return data.pm;
  const ai = getAiClient();
  if (ai.isFake || request.status !== 'draft') return data.pm ?? null;
  try {
    const [brands, approvers] = await Promise.all([getBrands(), getApprovers()]);
    const res = await ai.structured({
      name: 'pm_review',
      instructions: pmInstructions({ type, mode, data, requester, brands, approvers }),
      messages: [{ role: 'user', content: 'Review this brief as the project manager.' }],
      schema: pmReviewSchema,
    });
    await logAiCall(res.usage, actorEmail, 'pm_review', request.id);
    const pm = normalizePmReview(type, mode, data, res.data);
    await writeDraftKey(request.id, 'pm', pm);
    return pm;
  } catch (err) {
    console.error('pm_review failed', err);
    return data.pm ?? null;
  }
}

/** Saves the requester's answers to the PM agent's questions. */
export async function answerPm(r: DraftRef, answers: unknown) {
  if (r.request.status !== 'draft' || !answers || typeof answers !== 'object') return;
  const clean = Object.fromEntries(
    Object.entries(answers as Record<string, unknown>)
      .filter((e): e is [string, string] => typeof e[1] === 'string')
      .slice(0, 20),
  );
  await writeDraft(r.request.id, answerPmQuestions(r.data, clean));
}

const fieldIdsSchema = (ids: unknown) =>
  Array.isArray(ids) ? ids.filter((x): x is string => typeof x === 'string').slice(0, 50) : [];

/** "These are right": the requester checked the answers that were filled in for them. */
export async function confirmFilled(r: DraftRef, fieldIds: unknown) {
  if (r.request.status !== 'draft') return;
  await writeDraft(r.request.id, confirmAnswers(r.data, fieldIdsSchema(fieldIds)));
}

/** Takes the agent's wording for the chosen answers. */
export async function acceptRewrites(r: DraftRef, fieldIds: unknown) {
  if (r.request.status !== 'draft') return;
  await writeDraft(r.request.id, applyRewrites(r.type, r.mode, r.data, fieldIdsSchema(fieldIds)));
}
