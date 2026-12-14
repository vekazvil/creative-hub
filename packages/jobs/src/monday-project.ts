import {
  F,
  projectTasks,
  type ProjectPlanOptions,
  type RequestFormData,
  type WorkflowNames,
  type WorkType,
} from '@creative-hub/core';

/*
 * How a submitted request looks on the Creative Projects Master Board (option A): one item in
 * "📥 Brief & Planning", their columns filled from the brief, and the steps of the work as
 * subitems. The steps follow the type (see `processSteps` in core): a kickoff first, Copy only
 * when the team writes it, Review for complex work, Deployment when something goes out.
 * Columns are found by title, so the same code works on the sandbox copy and the real board.
 */

/** The board's own status labels. */
export const STATUS_PLANNING = 'Planning';
export const STATUS_MISSING_INFO = 'Missing Info/materials';

export const MONDAY_GROUP = '📥 Brief & Planning';

/** Column titles on the Master Board. */
export const COL = {
  status: '🚦 Status',
  priority: '⚡ Priority',
  brief: '📋 Brief Document',
  draftDue: '✏️ Draft Due Date',
  finalDeadline: '🏁 Final Deadline',
  approver: '🪙 Approver',
  owner: '👑 Owner',
  responsible: '🙋 Responsible',
  category: '📂 Category / Task Type',
  brand: '🏷️ Brand',
  drive: '📁 Drive Working Files',
} as const;

/** Our priorities on their Priority labels. */
const PRIORITY: Record<string, string> = {
  Normal: 'Normal',
  Urgent: 'High',
  Bomberazo: 'Critical ⚠️',
};

/** Our work types on existing Category / Task Type labels, so no new labels are made. */
const CATEGORY: Record<string, string> = {
  sell: 'Sell Sheet',
  ads: 'Digital Ads',
  pack: 'Packaging Design',
  event: 'Tradeshow / Event Materials',
  deck: 'Presentation/Deck',
  video: 'Video/Motion',
  social: 'Social Media Content',
  pos: 'POP Material',
  ecom: 'E-commerce',
  photo: 'Product Photography',
  merch: 'Design / Merchandising',
  email: 'Email Campaign',
  print: 'Print Design',
  brand: 'Brand Identity / Design',
  web: 'Web / Digital Development',
  campaign: 'Campaign',
  custom: 'General Creative Request',
};

/** Their Brand labels. Anything else is "Otro". */
const BRAND_LABELS = ['La Costeña', 'Jumex', 'Totis', 'Kerns', 'Vilore Foods', 'Tia Lupita'];
const plain = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]/gi, '')
    .toLowerCase();

export function brandLabel(brand: { code: string; name: string }): string {
  if (brand.code === '00') return 'Multi-Brand';
  return BRAND_LABELS.find((l) => plain(l) === plain(brand.name)) ?? 'Otro';
}

const iso = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);

export interface MondayProjectPlan {
  name: string;
  group: string;
  /** Values by column title, in Monday's column_values format. */
  values: Record<string, unknown>;
  /** Emails by people column title: approver, owners and responsible people. Empty ones left out. */
  people: Record<string, string[]>;
  subitems: string[];
}

export function mondayProjectPlan(opts: {
  type: WorkType;
  data: RequestFormData;
  project: { number: string; name: string };
  brand: { code: string; short: string | null; name: string };
  briefUrl: string;
  driveUrl?: string;
  /** Add the tasks of a complex request (TAILORED_PLAN). */
  tailored?: boolean;
  /** Finance and legal by name, written on their tasks. */
  people?: WorkflowNames;
  /** Sent with details still missing: the item starts as "Missing Info" instead of Planning. */
  missingInfo?: boolean;
}): MondayProjectPlan {
  const { type, data, project, brand, briefUrl, driveUrl, tailored, people: names } = opts;
  const v = data.values;
  const values: Record<string, unknown> = {
    [COL.status]: { label: opts.missingInfo ? STATUS_MISSING_INFO : STATUS_PLANNING },
    [COL.priority]: { label: PRIORITY[String(v[F.priority])] ?? 'Normal' },
    [COL.brief]: { url: briefUrl, text: `${project.number} brief` },
    [COL.brand]: { labels: [brandLabel(brand)] },
  };
  const category = CATEGORY[type.id];
  if (category) values[COL.category] = { labels: [category] };
  const draftDue = iso(v[F.firstDraft]);
  if (draftDue) values[COL.draftDue] = { date: draftDue };
  const finalDeadline = iso(v[F.finalFiles]);
  if (finalDeadline) values[COL.finalDeadline] = { date: finalDeadline };
  if (driveUrl) values[COL.drive] = { url: driveUrl, text: `${project.number} folder` };
  const people: Record<string, string[]> = {};
  for (const [column, fieldId] of [
    [COL.approver, F.approver],
    [COL.owner, F.owner],
    [COL.responsible, F.responsible],
  ] as const) {
    const emails = [v[fieldId] ?? []].flat().filter(Boolean);
    if (emails.length) people[column] = emails;
  }

  return {
    name: `${project.number} – ${brand.short ?? brand.name} – ${project.name}`,
    group: MONDAY_GROUP,
    values,
    people,
    subitems: processSubitems(type, data, project.name, { tailored, people: names }),
  };
}

/**
 * The tasks of the project as subitem names: the steps of the work (once per piece for a
 * campaign, none for website work), a follow-up for every outside contact nobody can reach yet,
 * and with `tailored` the extra tasks of a complex request. See `projectTasks` in core.
 */
export function processSubitems(
  type: WorkType,
  data: RequestFormData,
  title: string,
  opts: ProjectPlanOptions = {},
): string[] {
  return projectTasks(type, data, title, opts);
}
