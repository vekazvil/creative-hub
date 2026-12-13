import type { StoredForm } from './generate';
import type { MerchGroup, MerchSpec } from './merch';

/** Kinds of questions a form can ask. */
export type FieldKind =
  | 'text'
  | 'textarea'
  | 'number'
  | 'date'
  | 'choice' // one of `options`
  | 'multi' // any of `options`
  | 'file'
  | 'brand' // searchable brand list
  | 'person' // pick from the approvers list; stores the email
  | 'people' // several from the approvers list; stores their emails
  | 'products' // Brandfolder products by brand and SKU, plus free text; one per line
  | 'merch_items' // merch items from the list, each with its colours ("T-shirt|black, white")
  | 'contacts' // outside contacts, one per entry ("Role|Name|Company|Email|Phone|Note")
  | 'auto'; // filled by the system, read-only

export interface FieldDef {
  /** Stable key in the stored answers. */
  id: string;
  label: string;
  kind: FieldKind;
  required: boolean;
  options?: string[];
  placeholder?: string;
  hint?: string;
  /** Takes half the row on wide screens. */
  half?: boolean;
  /**
   * Asked only when another answer of the same form allows it: one of `anyOf` picked, or (for
   * merch items) an item that needs this kind of size question. A hidden question is not
   * required and stays out of the brief.
   */
  showWhen?: FieldCondition;
  /** Options that follow another answer: the print methods of the picked merch items. */
  dynamicOptions?: 'merch_methods';
  /** `merch_items` only: the options in their groups (Apparel, Bags…), as the form shows them. */
  itemGroups?: { label: string; items: string[] }[];
}

export type FieldCondition =
  { field: string; anyOf: string[] } | { field: string; spec: MerchSpec };

export type WorkTypeGroup = 'top' | 'more' | 'special';

export interface WorkType {
  id: string;
  code: string;
  name: string;
  group: WorkTypeGroup;
  /** Number of past projects of this kind (from the Drive analysis). */
  past: number;
  examples: string;
  /** An example past project, shown as a hint. */
  similar: string;
  /** Label of the type-specific date, e.g. "Meeting date". */
  dateLabel: string;
  /** Asks for products and SKUs. */
  products: boolean;
  /** Asks for a budget (something is produced or bought). */
  budget: boolean;
  /** The piece carries no text (e.g. photos), so the language is not asked. */
  noText?: boolean;
  sampleTitle: string;
  tip?: string;
  /** Set when the work follows a different process than Copy → Design → Review → Deployment. */
  process?: string;
  fields: FieldDef[];
}

/** Compact authoring format used in `work-types.data.ts`. */
export interface RawField {
  /** Only when the label changed after answers were stored: keeps the key they were saved under. */
  id?: string;
  label: string;
  kind: Exclude<FieldKind, 'brand' | 'person' | 'people' | 'products' | 'contacts' | 'auto'>;
  req?: boolean;
  opts?: string[];
  ph?: string;
  hint?: string;
  half?: boolean;
  showWhen?: FieldCondition;
  dynamicOptions?: FieldDef['dynamicOptions'];
}

export type RawWorkType = Omit<WorkType, 'fields'> & { fields: RawField[] };

/** One answer: text, a picked option, several options or file names. */
export type FieldValue = string | string[];
export type FieldValues = Record<string, FieldValue>;

/** Everything the requester has entered, stored as the draft and later as a brief version. */
export interface UploadedFileRef {
  id: string;
  name: string;
  parentId: string;
  fieldId: string;
  mimeType: string;
  size: number;
}

export interface RequestFormData {
  values: FieldValues;
  /** Drive staging references for files selected in the intake form. */
  uploads?: UploadedFileRef[];
  /** Campaign only: one entry per piece, each with its own type and answers. */
  pieces?: { type: string; values: FieldValues }[];
  /** Notes the requester pasted at the start, kept for reference. */
  notes?: string;
  /** Where AI-filled answers came from. Removed for a field once the requester changes it. */
  meta?: Record<string, FieldMeta>;
  /**
   * Generated form, for a request whose work type is `CUSTOM_TYPE_ID`. Set once by the server;
   * the client may only change which questions are `removed`.
   */
  form?: StoredForm;
  /**
   * Merch requests: the team's item list as it was when the form was open (the "Merch items"
   * page). Written by the server only; the options, the size questions and the brief follow it.
   */
  merch?: MerchGroup[];
  /** Who sent it through a public link; their email becomes the request's requester. */
  contact?: { name: string; email: string };
  /** The agent's read of the brief on "Check and send", cached until the answers change. */
  assist?: ReviewAssist;
  /** The project manager agent's open questions and the requester's answers. */
  pm?: PmReview;
  /** Open a Slack channel for the project. Always true since Dec 2026; older requests chose. */
  slackChannel?: boolean;
}

export type FieldSource = 'chat' | 'notes' | 'ai';

export interface FieldMeta {
  /** "chat": said in the chat. "notes": taken from the starting description. "ai": a suggestion. */
  source: FieldSource;
  note?: string;
  /** The requester confirmed a filled-in answer on "Check and send" without changing it. */
  checked?: boolean;
  /** Their own wording, kept when they take the suggested wording for a text answer. */
  original?: string;
}

/** A clearer wording the agent suggests for one of the requester's text answers. */
export interface BriefRewrite {
  fieldId: string;
  text: string;
}

export interface PmQuestion {
  id: string;
  /** Id of the PM skill it comes from, e.g. "budget". */
  skill: string;
  question: string;
  why: string;
  /** Must be answered before sending. */
  blocking: boolean;
}

export interface PmAnswer {
  skill: string;
  question: string;
  answer: string;
}

export interface PmReview {
  /** Hash of the answers the questions were asked from. */
  fingerprint: string;
  /** Still open. */
  questions: PmQuestion[];
  /** Answered; they go into the brief and are never asked again. */
  answered: PmAnswer[];
}

export interface ReviewAssist {
  /** Hash of the answers it was made from; a different hash means it is out of date. */
  fingerprint: string;
  summary: string;
  rewrites: BriefRewrite[];
}
