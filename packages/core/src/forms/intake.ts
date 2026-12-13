import { SUGGESTED_FIELDS } from './core-suggest';
import { z } from 'zod';

import type { RequestMode } from '../enums';
import { resolveProductAnswer, skusOfRequest, type SkuProduct } from '../skus';
import { approverLabel, matchApprover, type Approver } from './approvers';
import { brandLabel, matchBrand, type Brand } from './brands';
import { formatDate } from './brief';
import { cleanContacts, CONTACT_ROLES } from './contacts';
import { intakeGuide } from './intake-guides';
import { cleanPersonAnswer } from './involved';
import { cleanMerchItem, type MerchGroup } from './merch';
import {
  buildSections,
  F,
  isFilled,
  missingRequired,
  TEAM_ASSIGNED_FIELDS,
  requiredCount,
  type FormSection,
} from './sections';
import type {
  FieldDef,
  FieldKind,
  FieldMeta,
  FieldSource,
  FieldValue,
  RequestFormData,
  WorkType,
} from './types';
import { getWorkType, orderedWorkTypes } from './work-types';

/** The id the model uses in `question` when it asks what kind of work this is. */
export const WORK_TYPE_QUESTION = 'work_type';

/** What the model returns on every chat turn. */
// Field order matters: the model writes the answers and what is still missing first, then the
// one question with its options, then the reply, so the reply asks exactly that question.
export const intakeTurnSchema = z.object({
  workType: z
    .string()
    .nullable()
    .describe('Work type id from the catalog, or null if not clear yet.'),
  mode: z.enum(['new', 'update']).nullable(),
  answers: z
    .array(
      z.object({
        fieldId: z.string(),
        values: z
          .array(z.string())
          .describe('One item for single answers; several for multi-select.'),
        source: z.enum(['chat', 'ai']),
        note: z.string().nullable().describe('Required for source "ai": why you suggest it.'),
      }),
    )
    .describe('Answers that are new or changed, from anywhere in the conversation.'),
  stillMissing: z
    .array(z.string())
    .describe(
      'Ids of required fields still unanswered after these answers (excluding file fields).',
    ),
  question: z
    .object({
      fieldId: z
        .string()
        .describe(
          `Id of the one field the reply asks about, or "${WORK_TYPE_QUESTION}" when asking what kind of work it is.`,
        ),
      why: z
        .string()
        .nullable()
        .describe(
          'A few words on why this matters now, in the language of the reply (Spanish when the requester writes Spanish), e.g. "That decides the lengths."',
        ),
      options: z
        .array(
          z.object({
            value: z.string().describe('The answer, short. For choice and multi: an exact option.'),
            hint: z
              .string()
              .nullable()
              .describe(
                'A few words under the option, in the language of the reply (Spanish when the requester writes Spanish), e.g. "Reels and Stories" or "Same as last time".',
              ),
            recommended: z.boolean(),
          }),
        )
        .describe('Answers the requester can tap. Empty when you have nothing grounded to offer.'),
    })
    .nullable()
    .describe('The one question of this reply. Null when the brief is ready or nothing is asked.'),
  reply: z
    .string()
    .describe(
      'One sentence of what you understood, then the one question from `question`, with its reason.',
    ),
  ready: z.boolean().describe('True when stillMissing is empty.'),
});
export type IntakeTurn = z.infer<typeof intakeTurnSchema>;

/** An answer the requester can tap instead of typing. */
export interface IntakeOption {
  /** Sent as the requester's message when tapped. */
  value: string;
  label: string;
  hint?: string;
  recommended?: boolean;
}

/** The question the chat is waiting on, checked against the form. */
export interface IntakeQuestion {
  fieldId: string;
  label: string;
  kind: FieldKind | 'type';
  /** Several options can be picked before sending. */
  multi: boolean;
  why?: string;
  options: IntakeOption[];
  /** For dates: how long work like this usually takes the team. */
  usual?: { draftDays: number | null; finalDays: number; samples: number; label: string };
}

/** Chat state kept by the client and sent back every turn. */
export interface IntakeState {
  workType: string | null;
  mode: RequestMode;
  values: Record<string, FieldValue>;
  meta: Record<string, FieldMeta>;
  /** The open question with its tappable answers; absent when nothing is asked. */
  ask?: IntakeQuestion | null;
  /** The team's merch list, set by the server each turn (see `RequestFormData.merch`). */
  merch?: MerchGroup[];
}

export const emptyIntakeState = (): IntakeState => ({
  workType: null,
  mode: 'new',
  values: {},
  meta: {},
});

/** Not on the form any more; kept here so a stored or made-up answer can never come in by chat. */
const TEAM_ASSIGNED: ReadonlySet<string> = new Set(TEAM_ASSIGNED_FIELDS.map((f) => f.id));

/**
 * Fields the chat may fill: everything except files, system fields and what the creative team
 * assigns itself (approver, owner, responsible).
 */
export function chatFields(sections: FormSection[]): FieldDef[] {
  return sections
    .filter((s) => s.pieceIndex === undefined)
    .flatMap((s) => s.fields)
    .filter((f) => f.kind !== 'file' && f.kind !== 'auto' && !TEAM_ASSIGNED.has(f.id));
}

/** Later in the list = asked later. Fields of the work type itself come right after the brand. */
const ASK_RANK: Record<string, number> = {
  [F.currentFile]: 0,
  [F.changes]: 0,
  [F.brand]: 1,
  // the work type's own questions: 2
  [F.typeDate]: 3,
  [F.finalFiles]: 3,
  [F.firstDraft]: 3,
  [F.products]: 4,
  [F.objective]: 5,
  [F.audience]: 5,
  [F.message]: 5,
  [F.language]: 6,
  [F.contact]: 7,
  [F.priority]: 7,
  [F.freedom]: 7,
  [F.title]: 8,
};

/**
 * Required chat questions in the order to ask them, most important first: what decides the
 * rest of the brief (the brand, then the work type's own questions) before dates and wording.
 */
export function askOrder(sections: FormSection[]): FieldDef[] {
  const allowed = new Set(chatFields(sections).map((f) => f.id));
  return sections
    .filter((s) => s.pieceIndex === undefined)
    .flatMap((s) =>
      s.fields
        // Priority, creative freedom and language are suggested on the form, not asked.
        .filter((f) => f.required && allowed.has(f.id) && !SUGGESTED_FIELDS.has(f.id))
        .map((f) => ({ f, rank: ASK_RANK[f.id] ?? (s.id === 'type' ? 2 : 9) })),
    )
    .map((x, i) => ({ ...x, i }))
    .sort((a, b) => a.rank - b.rank || a.i - b.i)
    .map((x) => x.f);
}

function describeField(f: FieldDef, value: FieldValue | undefined): string {
  const parts = [`- ${f.id} (${f.kind}${f.required ? ', required' : ''}): ${f.label}`];
  if (f.options) parts.push(`  options: ${f.options.map((o) => JSON.stringify(o)).join(', ')}`);
  if (f.placeholder) parts.push(`  hint: ${f.placeholder}`);
  if (isFilled(value)) parts.push(`  current answer: ${JSON.stringify(value)}`);
  return parts.join('\n');
}

export function intakeInstructions(
  state: IntakeState,
  today: string,
  requesterName: string,
  brands: readonly Brand[],
  /** Facts from the server the reply must reflect, e.g. a brand name that isn't on the list. */
  serverNotes: string[] = [],
  approvers: readonly Approver[] = [],
  context: {
    /** Similar past projects from the team's board, one per line (see lib/past-work.ts). */
    pastProjects?: string[];
    /** Something the requester wrote themselves (not a tapped option), to reply in its language. */
    languageSample?: string;
  } = {},
): string {
  const { pastProjects = [], languageSample } = context;
  const type = state.workType ? getWorkType(state.workType) : undefined;
  const catalog = orderedWorkTypes()
    .map((t) => `- ${t.id}: ${t.name} — ${t.examples}`)
    .join('\n');

  const lines = [
    `You are Creative Hub, the intake assistant for the creative team at Vilore Foods (La Costeña USA). You help ${requesterName} turn a request into a complete brief by filling in a form.`,
    '',
    'How to talk:',
    '- Be brief, warm and plain. Always reply in the language the requester writes their own sentences in (English when they write in English). A tapped option such as "Paid social" or "9:16", or an English term inside a Spanish sentence, does not change the language: keep the one they used before. The form\'s Language field is the language of the deliverable, not of this chat.',
    '- Read the whole conversation, not just the last message. Fill every field the requester has already answered anywhere in it.',
    '- Start by confirming in a few words what you took from their latest message. Never recap the whole brief or repeat the form back.',
    '- Plain punctuation: no em dashes (—); use a comma, a colon or a new sentence.',
    '- Ask one question per reply, never a list: the first field of "Ask in this order" that is still unanswered after this turn\'s answers. Never say you need "a few details" without asking.',
    '- Ask in plain words, not field ids, and say in a few words why it matters when that is not obvious, e.g. "Is this for paid social or in store? That decides the lengths."',
    '- Skip what you already know. What the requester said is an answer, also when said in passing: "images for Amazon" answers the platform, "polish our deck" answers the scope, "an ad for Abasto magazine" answers the media and the publication. Fill those with source "chat" and ask the next question. Never ask them to confirm or repeat something they said.',
    '- Never ask who approves the work, who owns the project or who is responsible for it: the creative team assigns that after the request arrives. If the requester brings it up, say so in one sentence. The only person you ask about is the person involved (who knows more about the request, or approves it).',
    '- When every required question you can ask in chat is answered, say the brief is ready to check and set ready = true. Files and templates are added in the form, not in the chat.',
    '',
    'Help them answer (the `question` field):',
    '- An option is an answer the requester could give word for word, e.g. "Paid social" or "2". Never an instruction or a placeholder such as "Paste the link": for links, files and free descriptions leave options empty.',
    '- Do not only ask: propose. `question.options` are answers the requester taps instead of typing; a free text answer is always possible.',
    '- choice and multi fields: the options are shown automatically. Return only the ones you recommend (recommended = true) with a hint why, e.g. "Fits Reels and Stories" or "Same as last time".',
    '- text and number fields: give 2 to 5 short likely answers when the guide or a past project supports them; otherwise leave options empty. Never offer product data or names of people.',
    '- date fields: leave options empty, the system suggests dates from how long this work usually takes.',
    '- The link to the current file of an update: leave options empty, the system offers the last versions from the board. When a past project below has "Files:", you may say that the last version is offered under your reply.',
    `- When the work type is not clear, leave workType null, set fieldId to "${WORK_TYPE_QUESTION}" and give the 2 to 4 most likely work type names as options. When the requester names or taps a work type, set workType to it, also when you had guessed another one before.`,
    '- A recommendation is an offer, not an answer: never fill a field from the guide or from a past project yourself. The requester confirms by tapping or writing it.',
    '- Do not list the options again in the reply; they are shown under it. Write `why` and the hints in the same language as the reply; option values of choice and multi fields stay exactly as listed.',
    '',
    'Rules for answers (strict):',
    '- Fill a field only with what the requester actually said or attached. Use source "chat" for that.',
    '- Never invent facts. If something is not said, leave it out and ask.',
    '- Never fill product data (UPCs, GTINs, case data, net weights, SKU codes) yourself — only copy what the requester wrote. Never make up a project number.',
    '- You may suggest a value with source "ai" only for wording (title, objective) or an obvious default; always give a short note why. The requester confirms it later.',
    '- choice fields: exactly one of the listed options, spelled exactly. multi fields: a subset of the options.',
    '- merch_items field: one value per item, "Item|colors" with Item spelled exactly as one of the options, e.g. "T-shirt|black, white" or "Mug" when no colors were given. An item not on the list goes to the Other field as text.',
    `- date fields: YYYY-MM-DD, only for dates the requester gave. Today is ${today} (Texas). Resolve "next Friday" etc. from today. A date without a year is its next occurrence (never a past date).`,
    '- products field: one value per product, the whole name or SKU number in one value, as the requester wrote it ("chipotle 6 10" is one product, never one value per word). The system finds it in the product list; do not add a brand or a SKU they did not say.',
    '- brand field: one value per brand, the brand code (e.g. "01") when the brand is in the list below, also when the requester used another name for it. Several brands are fine. If they name a brand that is not in the list, return the name exactly as they said it; it goes to an admin, so ask which listed brand it belongs under.',
    `- contacts field (an outside contact at a retailer or a vendor, e.g. the Walmart rep, the printer, the photo studio; never someone inside the company): one value per contact, exactly "Role|Name|Company|Email|Phone|Note" with Role one of ${CONTACT_ROLES.join(', ')}. Leave a part empty when it was not said, and put what was said about it in Note, e.g. "Retailer|Mike|Walmart|||email to follow". A partial contact is fine: fill it and never ask for the missing parts. Return all contacts of the request, not only the new one.`,
    '- person field (the person involved: who knows more about the request, or approves it): the email of one person from the people list below. If the requester names someone who is not on the list, ask for their email and, once you have both, return exactly "Name <email>" (e.g. "Pedro Ruiz <pedro@partner.com>"), never the email alone; a name alone is not enough.',
    '- Return only answers that are new or changed in this turn.',
    '',
    'Brands (code short · name, other names in brackets):',
    ...brands.map(
      (b) => `- ${brandLabel(b)}${b.aliases.length ? ` (${b.aliases.join(', ')})` : ''}`,
    ),
    '',
    'People (name · role, email):',
    ...(approvers.some((a) => a.active)
      ? approvers.filter((a) => a.active).map((a) => `- ${approverLabel(a)}, ${a.email}`)
      : ['- none yet']),
    '',
    'Work types (pick one id as soon as it is clear; "campaign" is for several pieces with one idea):',
    catalog,
  ];

  if (type) {
    const sections = buildSections(type, state.mode, { values: state.values, merch: state.merch });
    lines.push(
      '',
      `Current work type: ${type.id} (${type.name}), ${state.mode === 'update' ? 'an update of something that exists' : 'new work'}.`,
      'Form fields (id, kind, label):',
      ...chatFields(sections).map((f) => describeField(f, state.values[f.id])),
    );
    // Questions the form shows only after another answer (ink colours after "Screen print", the
    // size questions after the merch items). Listed so that what the requester already said about
    // them is kept in the same turn; they are asked once they are on the form.
    const shown = new Set(sections.flatMap((s) => s.fields.map((f) => f.id)));
    const later = type.fields.filter(
      (f) => f.showWhen && !shown.has(f.id) && f.kind !== 'file' && f.kind !== 'auto',
    );
    if (later.length)
      lines.push(
        '',
        'Fields that appear after another answer (do not ask about them yet; fill one only when the requester already gave its answer and you fill the answer it depends on in this same turn):',
        ...later.map((f) => `- ${f.id} (${f.kind}): ${f.label}, after ${f.showWhen!.field}`),
      );
    const missing = askOrder(sections).filter((f) => !isFilled(state.values[f.id]));
    lines.push(
      '',
      `Ask in this order (required and still unanswered, most important first): ${missing.map((f) => f.id).join(', ') || 'none'}.`,
    );
    const guide = intakeGuide(type.id);
    if (guide.length) {
      lines.push(
        '',
        `What usually goes together for ${type.name.toLowerCase()} (use it to recommend options, and to ask its first question first):`,
        ...guide.map((g) => `- ${g}`),
      );
    }
    if (pastProjects.length) {
      lines.push(
        '',
        "Past projects like this one from the creative team's board (the same brand first, newest first):",
        ...pastProjects.map((p) => `- ${p}`),
        'Use them before the guide: when a past project answers the question you are asking, say what was done then and offer it as the recommended option, e.g. "The last video for this brand was delivered in 16:9 and 9:16. Do you want the same?" "Specs" are the facts read from that project\'s brief (what was made, shapes and sizes, lengths, where it ran): rely on them first, and name the project and its month when you cite one. State only what these lines say; never guess what a past project contained.',
      );
    }
  } else {
    lines.push('', 'The work type is not known yet. Work it out from the conversation, or ask.');
  }
  if (languageSample) {
    lines.push(
      '',
      `Reply in the language of this message, which the requester wrote themselves: ${JSON.stringify(languageSample)}`,
    );
  }
  if (serverNotes.length) {
    lines.push(
      '',
      'From the system (say this in your reply):',
      ...serverNotes.map((n) => `- ${n}`),
    );
  }
  return lines.join('\n');
}

/** What the reply must say about brand names that are not on the list. */
export function unknownBrandNote(name: string): string {
  return `The brand "${name}" is not on the brand list, so the Brand field is empty. It was sent to an admin. Ask which listed brand it belongs under (e.g. a parent brand), or whether it is new.`;
}

/** Checks the model's answers against the form and merges the valid ones into the state. */
export function applyIntakeTurn(
  state: IntakeState,
  turn: IntakeTurn,
  brands: readonly Brand[],
  approvers: readonly Approver[] = [],
  /** The Brandfolder products, so a product named in the chat becomes the picked one. */
  skus: readonly SkuProduct[] = [],
): { state: IntakeState; rejected: string[]; unknownBrands: string[] } {
  // `ask` is left out on purpose: the caller sets the new question (see `intakeQuestion`).
  const next: IntakeState = {
    workType: state.workType,
    mode: turn.mode ?? state.mode,
    values: { ...state.values },
    meta: { ...state.meta },
    ...(state.merch && { merch: state.merch }),
  };
  if (turn.workType && getWorkType(turn.workType)) next.workType = turn.workType;

  const type: WorkType | undefined = next.workType ? getWorkType(next.workType) : undefined;
  if (!type)
    return { state: next, rejected: turn.answers.map((a) => a.fieldId), unknownBrands: [] };
  const fields = chatFields(
    buildSections(type, next.mode, { values: next.values, merch: next.merch }),
  );
  let { rejected, unknownBrands } = mergeAnswers(
    next,
    fields,
    turn.answers,
    brands,
    approvers,
    skus,
  );
  // Some questions only exist once another is answered (ink colours after "Screen print", the
  // size questions after the merch items): answers to those are tried again on the form as it
  // stands now.
  const later = chatFields(
    buildSections(type, next.mode, { values: next.values, merch: next.merch }),
  );
  const retry = turn.answers.filter(
    (a) => rejected.includes(a.fieldId) && later.some((f) => f.id === a.fieldId),
  );
  if (retry.length && later.length !== fields.length) {
    const second = mergeAnswers(next, later, retry, brands, approvers, skus);
    rejected = [
      ...rejected.filter((id) => !retry.some((a) => a.fieldId === id)),
      ...second.rejected,
    ];
    unknownBrands = [...unknownBrands, ...second.unknownBrands];
  }
  return { state: next, rejected, unknownBrands };
}

const MAX_OPTIONS = 6;
const short = (text: string | null | undefined, max: number) => {
  const t = (text ?? '').trim().replace(/\s+/g, ' ');
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
};

/** What `intakeQuestion` may use besides the form. */
export interface QuestionContext {
  brands: readonly Brand[];
  approvers?: readonly Approver[];
  /** Dates to offer for a date question, earliest use first (see `suggestDates`). */
  dates?: Partial<Record<string, { date: string; hint?: string }[]>>;
  usual?: IntakeQuestion['usual'];
  /** Files of past projects for the same brand, offered when an update asks for the current one. */
  files?: { title: string; url: string; hint?: string }[];
}

/**
 * The model's question, checked against the form, or null when there is nothing to show. The
 * field must exist and still be open. Choice and multi questions always show every option of
 * the field (the model only marks which it recommends); other kinds show the model's own
 * suggestions, and dates come from the system, never from the model.
 */
export function intakeQuestion(
  state: IntakeState,
  asked: IntakeTurn['question'],
  ctx: QuestionContext,
): IntakeQuestion | null {
  if (!asked) return null;
  const why = short(asked.why, 140) || undefined;
  const given = asked.options
    .map((o) => ({ ...o, value: o.value.trim(), hint: short(o.hint, 60) || undefined }))
    .filter((o) => o.value);
  const type = state.workType ? getWorkType(state.workType) : undefined;

  if (!type) {
    if (asked.fieldId !== WORK_TYPE_QUESTION) return null;
    const types = orderedWorkTypes();
    const seen = new Set<string>();
    const options = given.flatMap((o): IntakeOption[] => {
      const v = o.value.toLowerCase();
      const t = types.find((t) => t.id === v || t.name.toLowerCase() === v);
      if (!t || seen.has(t.id)) return [];
      seen.add(t.id);
      return [{ value: t.name, label: t.name, hint: o.hint ?? short(t.examples, 60) }];
    });
    if (!options.length) return null;
    return {
      fieldId: WORK_TYPE_QUESTION,
      label: 'Kind of work',
      kind: 'type',
      multi: false,
      ...(why && { why }),
      options: options.slice(0, 4),
    };
  }

  const sections = buildSections(type, state.mode, { values: state.values, merch: state.merch });
  const f = chatFields(sections).find((x) => x.id === asked.fieldId);
  if (!f || isFilled(state.values[f.id])) return null;

  let options: IntakeOption[] = [];
  if (f.kind === 'choice' || f.kind === 'multi' || f.kind === 'merch_items') {
    options = f.options!.map((value) => {
      const hit = given.find((o) => o.value.toLowerCase() === value.toLowerCase());
      return {
        value,
        label: value,
        ...(hit?.hint && { hint: hit.hint }),
        ...(hit?.recommended && { recommended: true }),
      };
    });
  } else if (f.kind === 'date') {
    options = (ctx.dates?.[f.id] ?? []).map((d, i) => ({
      value: formatDate(d.date),
      label: formatDate(d.date),
      ...(d.hint && { hint: d.hint }),
      ...(i === 0 && { recommended: true }),
    }));
  } else if (f.id === F.currentFile) {
    // The last version, from the team's board; never a link the model wrote.
    options = (ctx.files ?? []).map((file, i) => ({
      value: file.url,
      label: short(file.title, 60),
      ...(file.hint && { hint: file.hint }),
      ...(i === 0 && { recommended: true }),
    }));
  } else if (f.kind === 'brand') {
    const seen = new Set<string>();
    options = given.flatMap((o) => {
      const b = matchBrand(ctx.brands, o.value)?.brand;
      if (!b || seen.has(b.code)) return [];
      seen.add(b.code);
      return [{ value: b.name, label: b.name, ...(o.hint && { hint: o.hint }) }];
    });
  } else if (f.kind === 'number') {
    options = given
      .filter((o) => /^\d+(\.\d+)?$/.test(o.value))
      .map((o) => ({ value: o.value, label: o.value, ...(o.hint && { hint: o.hint }) }));
  } else if (f.kind === 'text' || f.kind === 'textarea') {
    options = given
      .filter((o) => o.value.length <= 120)
      .map((o) => ({
        value: o.value,
        label: o.value,
        ...(o.hint && { hint: o.hint }),
        ...(o.recommended && { recommended: true }),
      }));
  }
  // products and person: the requester's own words only, so nothing to tap.
  const unique = options.filter(
    (o, i) => options.findIndex((x) => x.value.toLowerCase() === o.value.toLowerCase()) === i,
  );
  return {
    fieldId: f.id,
    label: f.label,
    kind: f.kind,
    multi: f.kind === 'multi' || f.kind === 'merch_items',
    ...(why && { why }),
    options:
      f.kind === 'choice' || f.kind === 'multi'
        ? unique
        : f.kind === 'merch_items'
          ? // The whole list is long: the recommended items first, then the rest.
            [...unique.filter((o) => o.recommended), ...unique.filter((o) => !o.recommended)]
          : unique.slice(0, MAX_OPTIONS),
    ...(f.kind === 'date' && ctx.usual && { usual: ctx.usual }),
  };
}

/** One answer from the model, before it is checked. */
export interface ModelAnswer {
  fieldId: string;
  values: string[];
  source: FieldSource;
  note: string | null;
}

/**
 * Checks answers against the fields and writes the valid ones into `target` (mutated).
 * Brands and approvers are resolved to the list; choices, dates and numbers must be valid.
 */
export function mergeAnswers(
  target: { values: Record<string, FieldValue>; meta: Record<string, FieldMeta> },
  fieldList: readonly FieldDef[],
  answers: readonly ModelAnswer[],
  brands: readonly Brand[],
  approvers: readonly Approver[] = [],
  skus: readonly SkuProduct[] = [],
): { rejected: string[]; unknownBrands: string[] } {
  const rejected: string[] = [];
  const unknownBrands: string[] = [];
  const fields = new Map(fieldList.map((f) => [f.id, f]));
  // Products last: they are looked up among the brands of the request, which may arrive with them.
  const isProducts = (a: ModelAnswer) => fields.get(a.fieldId)?.kind === 'products';
  const ordered = [...answers.filter((a) => !isProducts(a)), ...answers.filter(isProducts)];
  for (const a of ordered) {
    const f = fields.get(a.fieldId);
    let note = a.note;
    let values = a.values;
    if (f?.kind === 'brand') {
      // The model may give codes, names or other names for the brands; resolve each here.
      const said = a.values
        .flatMap((v) => v.split(/[,;\n]/))
        .map((v) => v.trim())
        .filter(Boolean);
      const hits = said.map((s) => ({ said: s, hit: matchBrand(brands, s) }));
      // A made-up code is just wrong; only a real name goes to an admin.
      for (const h of hits) if (!h.hit && !/^\d+\b/.test(h.said)) unknownBrands.push(h.said);
      const found = hits.flatMap((h) => h.hit ?? []);
      if (!found.length) {
        // The requester named another brand: the old one no longer holds.
        delete target.values[f.id];
        delete target.meta[f.id];
        rejected.push(a.fieldId);
        continue;
      }
      const via = found.filter((h) => h.via).map((h) => `“${h.via}” is ${brandLabel(h.brand)}`);
      if (via.length) note ??= via.join('; ');
      target.values[f.id] = [...new Set(found.map((h) => h.brand.code))];
      target.meta[f.id] = { source: a.source, ...(note && { note }) };
      continue;
    }
    if (f?.kind === 'person') {
      // Someone on the People list (by name or email), or a new person with name and email.
      const person = cleanPersonAnswer(a.values, approvers);
      if (!person) {
        rejected.push(a.fieldId);
        continue;
      }
      values = [person];
    }
    if (f?.kind === 'people') {
      // Same list; names the model could not match are dropped, the rest are kept.
      const said = a.values.flatMap((v) => v.split(/[,;\n]/));
      values = [...new Set(said.flatMap((v) => matchApprover(approvers, v)?.email ?? []))];
      if (!values.length) {
        rejected.push(a.fieldId);
        continue;
      }
    }
    if (f?.kind === 'products') {
      // The product of the list the requester means, never a new one per word they typed.
      values = resolveProductAnswer(
        skusOfRequest(skus, brands, target.values[F.brand], target.values[F.coBrands]),
        a.values,
      );
    }
    const value = f ? cleanValue(f, values) : undefined;
    // Product data only ever comes from the requester's own words.
    if (!f || value === undefined || (f.id === 'products' && a.source === 'ai')) {
      rejected.push(a.fieldId);
      continue;
    }
    target.values[f.id] = value;
    target.meta[f.id] = { source: a.source, ...(note && { note }) };
  }
  return { rejected, unknownBrands };
}

function cleanValue(f: FieldDef, values: string[]): FieldValue | undefined {
  const vals = values.map((v) => v.trim()).filter(Boolean);
  if (vals.length === 0) return undefined;
  switch (f.kind) {
    case 'people':
      return vals;
    case 'multi': {
      const ok = vals.filter((v) => f.options!.includes(v));
      return ok.length ? ok : undefined;
    }
    case 'merch_items': {
      const ok = [
        ...new Set(vals.map((v) => cleanMerchItem(v, f.options)).filter((v): v is string => !!v)),
      ];
      return ok.length ? ok : undefined;
    }
    case 'contacts':
      return cleanContacts(vals);
    case 'choice':
      return f.options!.includes(vals[0]!) ? vals[0] : undefined;
    case 'date':
      return /^\d{4}-\d{2}-\d{2}$/.test(vals[0]!) ? vals[0] : undefined;
    case 'number':
      return /^\d+(\.\d+)?$/.test(vals[0]!) ? vals[0] : undefined;
    default:
      return vals.join('\n');
  }
}

/**
 * Puts each numbered question on its own line. The model sometimes writes
 * "Got it. 1. … 2. … 3. …" in one paragraph.
 */
export function formatReply(reply: string): string {
  // "1." or "1)" at the start or after a space.
  if (!/(^|\s)1[.)]\s/.test(reply)) return reply.trim();
  return reply
    .replace(/[ \t]+(?=[1-9][.)]\s)/g, '\n')
    .replace(/(^|\n)([1-9])\)\s/g, '$1$2. ')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

/** Name of a chat in the list: the brief's title, else the work type, else the first message. */
export function chatTitle(state: IntakeState, firstMessage: string): string {
  const title = typeof state.values.title === 'string' ? state.values.title.trim() : '';
  if (title) return title.slice(0, 120);
  const type = state.workType ? getWorkType(state.workType) : undefined;
  if (type) return type.name;
  const text = firstMessage.trim().replace(/\s+/g, ' ');
  return text.length > 60 ? `${text.slice(0, 57).trimEnd()}…` : text;
}

/**
 * The latest message the requester wrote in their own words, cut short: the reply follows its
 * language. Tapped options ("Paid social", "16:9, 9:16") are English whatever they speak, so
 * short messages without a sentence in them are passed over.
 */
export function languageSample(
  messages: readonly { role: 'user' | 'assistant'; content: string }[],
): string | undefined {
  const own = messages.filter((m) => m.role === 'user').map((m) => m.content.trim());
  const sentence = own.findLast(
    (t) => t.split(/\s+/).filter((w) => /\p{L}{2,}/u.test(w)).length >= 4,
  );
  return (sentence ?? own[0])?.slice(0, 200);
}

/** How many recent messages the model reads. The answers so far travel in the state. */
export const CHAT_HISTORY_WINDOW = 30;

export interface IntakeSummary {
  answered: number;
  suggestions: number;
  missing: number;
  /** Required questions on the form, in total. */
  required: number;
}

/** Counts for the "brief to check" card at the end of the chat. */
export function summarizeIntake(state: IntakeState): IntakeSummary | null {
  const type = state.workType ? getWorkType(state.workType) : undefined;
  if (!type) return null;
  const data: RequestFormData = { values: state.values, merch: state.merch };
  const sections = buildSections(type, state.mode, data);
  return {
    answered: Object.values(state.values).filter(isFilled).length,
    suggestions: Object.values(state.meta).filter((m) => m.source === 'ai').length,
    missing: missingRequired(sections, data).length,
    required: requiredCount(sections),
  };
}
