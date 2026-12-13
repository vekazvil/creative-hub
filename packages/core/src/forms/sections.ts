import type { RequestMode } from '../enums';
import { asksOutsideContacts, OUTSIDE_CONTACTS_FIELD } from './contacts';
import {
  MERCH_GROUPS,
  merchItemNamesOf,
  type MerchGroup,
  MERCH_ITEMS_FIELD,
  merchItemNames,
  merchMethodsFor,
  merchSpecsFor,
} from './merch';
import type { FieldDef, FieldValue, FieldValues, RequestFormData, WorkType } from './types';
import { getWorkType } from './work-types';

export interface FormSection {
  id: string;
  eyebrow: string;
  title: string;
  intro?: string;
  tip?: string;
  fields: FieldDef[];
  /** Campaign piece sections: index into `RequestFormData.pieces`. */
  pieceIndex?: number;
}

/** Shared field ids, used across the app (title, brand, dates, …). */
export const F = {
  title: 'title',
  brand: 'brand',
  coBrands: 'co_brands',
  language: 'language',
  products: 'products',
  objective: 'objective',
  audience: 'audience',
  message: 'key_message',
  requester: 'requester',
  currentFile: 'current_file',
  changes: 'what_changes',
  keep: 'what_stays',
  firstDraft: 'first_draft',
  finalFiles: 'final_files',
  typeDate: 'type_date',
  approver: 'approver',
  owner: 'owner',
  responsible: 'responsible',
  contact: 'point_of_contact',
  outsideContacts: OUTSIDE_CONTACTS_FIELD,
  priority: 'priority',
  freedom: 'creative_freedom',
  budget: 'budget',
  files: 'files',
  links: 'links',
  notes: 'notes',
} as const;

export const PRIORITY_OPTIONS = ['Normal', 'Urgent', 'Bomberazo'];

function basics(type: WorkType): FieldDef[] {
  return [
    {
      id: F.title,
      label: 'Title',
      kind: 'text',
      required: true,
      placeholder: `e.g. ${type.sampleTitle}`,
      half: true,
    },
    {
      id: F.brand,
      label: 'Brand',
      kind: 'brand',
      required: true,
      placeholder: 'Search brands, e.g. La Costeña',
      hint: 'Pick one or more. A new name goes under a related brand until an admin confirms it.',
      half: true,
    },
    ...(type.products
      ? [
          {
            id: F.products,
            label: 'Products and SKUs',
            kind: 'products',
            required: true,
            placeholder: 'Search by SKU or product name',
            hint: 'From Brandfolder, for the brands picked above. Not there yet? Type it and add it as a new product.',
          } satisfies FieldDef,
        ]
      : []),
    // Only for pieces that carry text; suggested from how the brief is written.
    ...(type.noText
      ? []
      : [
          {
            id: F.language,
            label: 'Language',
            kind: 'choice',
            required: true,
            options: ['English', 'Spanish', 'Bilingual'],
            half: true,
          } satisfies FieldDef,
        ]),
    {
      id: F.objective,
      label: 'Objective',
      kind: 'textarea',
      required: true,
      placeholder: 'What should this achieve? More than “sell more”.',
    },
    {
      id: F.audience,
      label: 'Audience',
      kind: 'text',
      required: true,
      placeholder: 'Who exactly, e.g. category buyers at Kroger',
    },
    {
      id: F.message,
      label: 'Key message or mandatory copy',
      kind: 'textarea',
      required: true,
      placeholder: 'The one thing it must say, plus lines that must appear',
    },
    {
      id: F.requester,
      label: 'Requester',
      kind: 'auto',
      required: false,
      hint: 'From your company account. The PM can send a request for someone else.',
    },
  ];
}

const updateFields: FieldDef[] = [
  {
    id: F.currentFile,
    label: 'Link to the current file or project',
    kind: 'text',
    required: true,
    placeholder: 'Drive link or project number, e.g. 01-.250',
  },
  {
    id: F.changes,
    label: 'What changes',
    kind: 'textarea',
    required: true,
    placeholder: 'e.g. new packaging shots and the new 8 oz size',
  },
  {
    id: F.keep,
    label: 'What must stay the same',
    kind: 'textarea',
    required: false,
    placeholder: 'e.g. layout, claims, legal lines',
  },
];

/**
 * Who approves, owns and does the work. The creative team assigns these on its side after the
 * request arrives, so the requester is never asked: they are not on the form or in the chat.
 * The definitions stay so that requests sent before this still show the people named then.
 */
export const TEAM_ASSIGNED_FIELDS: FieldDef[] = [
  { id: F.approver, label: 'Approver', kind: 'person', required: false },
  { id: F.owner, label: 'Owner', kind: 'people', required: false },
  { id: F.responsible, label: 'Responsible', kind: 'people', required: false },
];

function dateFields(type: WorkType): FieldDef[] {
  return [
    {
      id: F.firstDraft,
      label: 'First draft',
      kind: 'date',
      required: true,
      half: true,
      hint: 'For your first round of feedback.',
    },
    { id: F.finalFiles, label: 'Final files', kind: 'date', required: true, half: true },
    { id: F.typeDate, label: type.dateLabel, kind: 'date', required: true, half: true },
    {
      id: F.contact,
      label: 'Person involved',
      kind: 'person',
      required: true,
      placeholder: 'Search people, or add someone new',
      hint: 'Knows more about this request, or approves it. They get an email when it is sent, when a draft is ready and when it is approved.',
      half: true,
    },
    {
      id: F.priority,
      label: 'Priority',
      kind: 'choice',
      required: true,
      options: PRIORITY_OPTIONS,
      half: true,
      hint: 'Under 5 working days, the PM or creative manager approves first.',
    },
    {
      id: F.freedom,
      label: 'Creative freedom',
      kind: 'choice',
      required: true,
      options: ['Low', 'Medium', 'High'],
      half: true,
    },
  ];
}

/**
 * The point of contact at a retailer or vendor, when one is part of the job. Never required: a
 * partial contact is accepted and the missing details become a follow-up task for the team.
 */
const outsideContactsField: FieldDef = {
  id: F.outsideContacts,
  label: 'Retailer or vendor contact',
  kind: 'contacts',
  required: false,
  hint: 'The outside person for this job, e.g. the retailer rep, the printer or the studio. A name is enough: missing details become a follow-up for the team.',
};

const budgetFields: FieldDef[] = [
  {
    id: F.budget,
    label: 'Budget',
    kind: 'text',
    required: false,
    placeholder: 'Production and media, if known',
  },
];

const fileFields: FieldDef[] = [
  { id: F.files, label: 'Upload files', kind: 'file', required: false },
  {
    id: F.links,
    label: 'Reference links',
    kind: 'textarea',
    required: false,
    placeholder: 'Links to references or source files, one per line',
  },
  {
    id: F.notes,
    label: 'Notes',
    kind: 'textarea',
    required: false,
    placeholder: 'Anything else the team should know',
  },
];

/** Whether a question is asked, given the other answers of the same form. */
export function fieldShown(
  field: FieldDef,
  values: FieldValues,
  merch: readonly MerchGroup[] = MERCH_GROUPS,
): boolean {
  const when = field.showWhen;
  if (!when) return true;
  const answer = values[when.field];
  if ('spec' in when) return merchSpecsFor(merchItemNames(answer), merch).includes(when.spec);
  const picked = Array.isArray(answer) ? answer : answer ? [answer] : [];
  return picked.some((v) => when.anyOf.includes(v));
}

/**
 * The questions as they stand for these answers: hidden ones left out, options that follow
 * another answer filled in. Every form is built through this, so the form, the chat, the checks
 * and the brief agree on what is asked.
 */
export function resolveFields(
  fields: FieldDef[],
  values: FieldValues = {},
  /** The team's merch list as it travels with the request; the built-in list without one. */
  merch: readonly MerchGroup[] = MERCH_GROUPS,
): FieldDef[] {
  return fields
    .filter((f) => fieldShown(f, values, merch))
    .map((f) => {
      if (f.dynamicOptions === 'merch_methods')
        return {
          ...f,
          options: merchMethodsFor(merchItemNames(values[MERCH_ITEMS_FIELD]), merch),
        };
      if (f.kind === 'merch_items')
        return {
          ...f,
          options: merchItemNamesOf(merch),
          itemGroups: merch.map((g) => ({ label: g.label, items: g.items.map((i) => i.name) })),
        };
      return f;
    });
}

/** The sections of the form for one work type, in order. */
export function buildSections(
  type: WorkType,
  mode: RequestMode,
  data?: RequestFormData,
): FormSection[] {
  const isCampaign = type.id === 'campaign';
  // Dates come first: they decide whether the request is urgent and what the team can plan.
  const sections: FormSection[] = [
    {
      id: 'dates',
      eyebrow: 'Dates and contact',
      title: 'When and who',
      intro: 'Real calendar dates only, counted in Texas working days.',
      fields: [
        ...dateFields(type),
        ...(asksOutsideContacts(type, data?.values) ? [outsideContactsField] : []),
      ],
    },
    { id: 'basics', eyebrow: 'For every request', title: 'Basics', fields: basics(type) },
  ];
  if (mode === 'update') {
    sections.push({
      id: 'update',
      eyebrow: 'Update',
      title: 'What are we updating?',
      intro: 'Link the version that exists today, so nobody starts from scratch.',
      fields: updateFields,
    });
  }
  sections.push({
    id: 'type',
    eyebrow: type.code,
    title: isCampaign ? 'Campaign strategy' : `${type.name} details`,
    intro: isCampaign
      ? 'Asked once for the whole campaign. Each piece gets its own short form below.'
      : 'Only the questions this kind of work needs.',
    ...(type.tip && { tip: type.tip }),
    fields: resolveFields(type.fields, data?.values, data?.merch),
  });
  if (isCampaign) {
    (data?.pieces ?? []).forEach((piece, i, all) => {
      const pt = getWorkType(piece.type);
      if (!pt) return;
      sections.push({
        id: `piece-${i}`,
        eyebrow: `Piece ${i + 1} of ${all.length} · ${pt.code}`,
        title: pt.name,
        fields: resolveFields(pt.fields, piece.values, data?.merch),
        pieceIndex: i,
      });
    });
  }
  if (type.budget) {
    sections.push({
      id: 'budget',
      eyebrow: 'Budget',
      title: 'Budget',
      intro: 'Something here is produced or bought.',
      fields: budgetFields,
    });
  }
  sections.push({
    id: 'files',
    eyebrow: 'Files',
    title: 'References, files and notes',
    intro: 'Files go straight into the project folder.',
    fields: fileFields,
  });
  return sections;
}

export function isFilled(value: FieldValue | undefined): boolean {
  if (value === undefined) return false;
  return Array.isArray(value) ? value.length > 0 : value.trim().length > 0;
}

export function sectionValue(data: RequestFormData, section: FormSection, fieldId: string) {
  return section.pieceIndex === undefined
    ? data.values[fieldId]
    : data.pieces?.[section.pieceIndex]?.values[fieldId];
}

export interface MissingField {
  sectionId: string;
  fieldId: string;
  label: string;
}

/** Required questions without an answer, in form order. */
export function missingRequired(sections: FormSection[], data: RequestFormData): MissingField[] {
  const missing: MissingField[] = [];
  for (const s of sections) {
    for (const f of s.fields) {
      if (f.required && !isFilled(sectionValue(data, s, f.id))) {
        missing.push({ sectionId: s.id, fieldId: f.id, label: f.label });
      }
    }
  }
  return missing;
}

export function requiredCount(sections: FormSection[]): number {
  return sections.reduce((n, s) => n + s.fields.filter((f) => f.required).length, 0);
}
