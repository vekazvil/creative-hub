import 'server-only';

import {
  applyIntakeTurn,
  brandCodes,
  F,
  formatReply,
  intakeInstructions,
  intakeQuestion,
  intakeTurnSchema,
  languageSample,
  suggestDates,
  todayInTexas,
  unknownBrandNote,
  type IntakeState,
  type QuestionContext,
} from '@creative-hub/core';

import { getAiClient, logAiCall } from './ai';
import { getApprovers } from './approvers';
import { getBrands, suggestBrandName } from './brands';
import { getMerchCatalog } from './merch-catalog';
import { freshPastWork, getTypeTiming, pastProjectsForChat } from './past-work';
import { getSkuProducts } from './skus';

export interface IntakeTurnResult {
  state: IntakeState;
  reply: string;
  ready: boolean;
  demo: boolean;
}

/**
 * One turn of the intake assistant, shared by the chat page and the assistant on top of every
 * form: ask the model with what is known so far and the team's past projects, apply its answers
 * to the brief, and work out the one question to show with its tappable answers.
 * `fixedType`: on a form the work type is chosen and stays.
 */
export async function runIntakeTurn(opts: {
  state: IntakeState;
  messages: { role: 'user' | 'assistant'; content: string }[];
  user: { email: string; name: string };
  fixedType?: string;
  notes?: string[];
}): Promise<IntakeTurnResult> {
  const { user, messages: msgs } = opts;
  // The team's merch list: the item options and the print methods the chat may offer.
  let state: IntakeState = { ...opts.state, merch: await getMerchCatalog() };
  const ai = getAiClient();
  const today = todayInTexas();
  const [brands, approvers, skus] = await Promise.all([
    getBrands(),
    getApprovers(),
    getSkuProducts(),
  ]);
  const unknownBrands = new Set<string>();
  const baseNotes = opts.notes ?? [];

  // What the team did before for this kind of work and brand; the assistant builds on it.
  const noPast: Awaited<ReturnType<typeof pastProjectsForChat>> = { lines: [], files: [] };
  const pastFor = async (s: IntakeState) =>
    s.workType
      ? pastProjectsForChat(s.workType, brandCodes(s.values[F.brand])).catch((err) => {
          console.error('past projects for chat failed', err);
          return noPast;
        })
      : noPast;
  await freshPastWork();

  const ask = async (s: IntakeState, notes: string[] = []) => {
    const res = await ai.structured({
      name: 'intake_turn',
      instructions: intakeInstructions(
        s,
        today,
        user.name,
        brands,
        [...baseNotes, ...notes],
        approvers,
        { pastProjects: (await pastFor(s)).lines, languageSample: languageSample(msgs) },
      ),
      messages: msgs,
      schema: intakeTurnSchema,
    });
    if (!ai.isFake) await logAiCall(res.usage, user.email, 'intake');
    return res.data;
  };
  const apply = (t: Awaited<ReturnType<typeof ask>>) => {
    const res = applyIntakeTurn(state, t, brands, approvers, skus);
    res.unknownBrands.forEach((b) => unknownBrands.add(b));
    if (opts.fixedType) res.state.workType = opts.fixedType;
    return res.state;
  };

  let turn = await ask(state);
  const typeBefore = state.workType;
  state = apply(turn);
  // The type became clear in this turn: ask again with its fields, so nothing said so far is lost.
  if (!typeBefore && state.workType && !ai.isFake) {
    turn = await ask(state);
    state = apply(turn);
  }
  // A brand name we don't know: ask once more so the reply says so instead of pretending.
  if (unknownBrands.size && !ai.isFake) {
    turn = await ask(state, [...unknownBrands].map(unknownBrandNote));
    state = applyIntakeTurn(state, turn, brands, approvers, skus).state;
    if (opts.fixedType) state.workType = opts.fixedType;
  }
  const reply = formatReply(turn.reply);
  const ready = turn.ready;
  // The question of this reply with answers to tap, checked against the form.
  state.ask = ready
    ? null
    : intakeQuestion(state, turn.question, {
        brands,
        approvers,
        ...(await dateOffers(state, today)),
        files: (await pastFor(state)).files,
      });

  // It waits for an admin; the field stays empty until then.
  await Promise.all([...unknownBrands].map((b) => suggestBrandName(b, user.email)));
  return { state, reply, ready, demo: ai.isFake };
}

/**
 * Dates to offer when the assistant asks for one: counted from how long the team usually takes
 * for this kind of work (their board), around a final date the requester already gave.
 */
async function dateOffers(
  state: IntakeState,
  today: string,
): Promise<Pick<QuestionContext, 'dates' | 'usual'>> {
  const timing = state.workType ? await getTypeTiming(state.workType).catch(() => null) : null;
  if (!timing) return {};
  const final = state.values[F.finalFiles];
  const s = suggestDates(timing, today, { finalFiles: typeof final === 'string' ? final : null });
  const days = (n: number) => `Usually ${n} working ${n === 1 ? 'day' : 'days'}`;
  return {
    usual: timing,
    dates: {
      [F.finalFiles]: [{ date: s.finalFiles, hint: days(timing.finalDays) }],
      [F.firstDraft]: [
        {
          date: s.firstDraft,
          hint: timing.draftDays !== null ? days(timing.draftDays) : 'Leaves time for feedback',
        },
      ],
    },
  };
}
