import { subitemsText } from './process';
import type { RequestMode } from '../enums';
import { approverLabel, findApprover, type Approver } from './approvers';
import { contactFollowUps, contactsLabel } from './contacts';
import { brandCodes, brandLabel, findBrand, type Brand } from './brands';
import {
  buildSections,
  F,
  isFilled,
  sectionValue,
  TEAM_ASSIGNED_FIELDS,
  type FormSection,
} from './sections';
import type { FieldDef, FieldValue, RequestFormData, WorkType } from './types';
import { involvedPerson } from './involved';
import { merchItemsLabel } from './merch';
import { PM_SKILLS } from './pm-skills';
import { getWorkType } from './work-types';

export interface BriefRow {
  /** Form field the row comes from, when there is one. */
  id?: string;
  label: string;
  value: string;
  /** Section of the form to jump to when editing. */
  sectionId?: string;
}

export interface BriefSection {
  code: 'A' | 'B' | 'C' | 'D' | 'E';
  title: string;
  rows: BriefRow[];
}

export function formatDate(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const [y, m, d] = iso.split('-').map(Number);
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(y!, m! - 1, d!)));
}

export function displayValue(
  field: FieldDef,
  value: FieldValue | undefined,
  brands: readonly Brand[],
  approvers: readonly Approver[] = [],
): string {
  if (!isFilled(value)) return '';
  if (field.kind === 'brand')
    return brandCodes(value)
      .map((code) => {
        const b = findBrand(brands, code);
        return b ? brandLabel(b) : code;
      })
      .join(', ');
  if (field.kind === 'people')
    return [value!]
      .flat()
      .map((email) => {
        const a = findApprover(approvers, email);
        return a ? `${a.name} (${a.email})` : email;
      })
      .join(', ');
  if (field.kind === 'merch_items' && Array.isArray(value)) return merchItemsLabel(value);
  if (field.kind === 'contacts') return contactsLabel(value);
  if (Array.isArray(value)) return value.join(', ');
  if (field.kind === 'date') return formatDate(value!);
  if (field.kind === 'person') {
    const a = findApprover(approvers, value!);
    if (a) return `${approverLabel(a)} (${a.email})`;
    // Someone not on the People list, typed as "Name <email>".
    const p = involvedPerson(value, approvers);
    return p ? (p.name ? `${p.name} (${p.email})` : p.email) : value!;
  }
  return value!;
}

/** The brief the creative team gets, in sections A–E. Empty optional answers are left out. */
export function buildBrief(
  type: WorkType,
  mode: RequestMode,
  data: RequestFormData,
  requester: string,
  brands: readonly Brand[],
  approvers: readonly Approver[] = [],
): BriefSection[] {
  const sections = buildSections(type, mode, data);
  const lookup = new Map<string, { section: FormSection; field: FieldDef }>();
  for (const s of sections)
    for (const f of s.fields)
      if (s.pieceIndex === undefined) lookup.set(f.id, { section: s, field: f });
  // No longer asked; shown only on older requests that named these people.
  const dates = sections.find((s) => s.id === 'dates');
  if (dates) for (const f of TEAM_ASSIGNED_FIELDS) lookup.set(f.id, { section: dates, field: f });

  const row = (id: string, labelOverride?: string): BriefRow | null => {
    const hit = lookup.get(id);
    if (!hit) return null;
    const value = displayValue(hit.field, sectionValue(data, hit.section, id), brands, approvers);
    if (!value && !hit.field.required) return null;
    return { id, label: labelOverride ?? hit.field.label, value, sectionId: hit.section.id };
  };
  const rows = (list: (BriefRow | null)[]) => list.filter((r): r is BriefRow => r !== null);

  const typeSection = sections.find((s) => s.id === 'type')!;
  const production: BriefRow[] = [];
  if (mode === 'update')
    production.push(
      ...rows([row(F.currentFile, 'Current file or project'), row(F.changes), row(F.keep)]),
    );
  for (const f of typeSection.fields) {
    const value = displayValue(f, data.values[f.id], brands);
    if (value || f.required) production.push({ label: f.label, value, sectionId: 'type' });
  }
  // Answers to questions this type no longer asks (the forms were cut to five questions per
  // type in Dec 2026): a request sent before still shows what was answered then.
  // Not the core answers, and not a question of this type that is hidden for these answers.
  const known = new Set<string>([...Object.values(F), ...type.fields.map((f) => f.id)]);
  for (const [id, raw] of Object.entries(data.values)) {
    if (lookup.has(id) || known.has(id)) continue;
    const value = Array.isArray(raw) ? raw.join(', ') : raw.trim();
    if (!value) continue;
    const words = id.replaceAll('_', ' ');
    production.push({
      label: words.charAt(0).toUpperCase() + words.slice(1),
      value,
      sectionId: 'type',
    });
  }
  for (const s of sections.filter((x) => x.pieceIndex !== undefined)) {
    const pt = getWorkType(data.pieces![s.pieceIndex!]!.type)!;
    const answered = s.fields
      .map((f) => [f.label, displayValue(f, sectionValue(data, s, f.id), brands)] as const)
      .filter(([, v]) => v)
      .map(([l, v]) => `${l}: ${v}`);
    production.push({
      label: `Piece ${s.pieceIndex! + 1}: ${pt.name}`,
      value: answered.join(' · '),
      sectionId: s.id,
    });
  }

  const brand = row(F.brand, 'Brand and co-brands');
  const co = displayValue(
    { id: F.coBrands, label: '', kind: 'text', required: false },
    data.values[F.coBrands],
    brands,
  );
  if (brand && co) brand.value = brand.value ? `${brand.value} + ${co}` : co;

  const draft = displayValue(
    { id: '', label: '', kind: 'date', required: true },
    data.values[F.firstDraft],
    brands,
  );
  const final = displayValue(
    { id: '', label: '', kind: 'date', required: true },
    data.values[F.finalFiles],
    brands,
  );

  return [
    {
      code: 'A',
      title: 'Overview',
      rows: rows([
        row(F.title),
        brand,
        { label: 'Type', value: type.name },
        {
          label: 'Kind of work',
          value: mode === 'update' ? 'Update of an existing asset' : 'New work',
        },
        row(F.priority),
        {
          id: 'dates',
          label: 'First draft and final files',
          value: draft && final ? `${draft} · ${final}` : draft || final,
          sectionId: 'dates',
        },
        row(F.typeDate),
      ]),
    },
    {
      code: 'B',
      title: 'Strategy',
      rows: rows([
        row(F.objective),
        row(F.audience),
        row(F.message),
        row(F.language),
        row(F.products),
      ]),
    },
    { code: 'C', title: 'Production', rows: production },
    {
      code: 'D',
      title: 'Creative direction',
      rows: rows([
        row(F.freedom),
        row(F.budget),
        row(F.files, 'Files'),
        row(F.links, 'References and links'),
        row(F.notes),
      ]),
    },
    {
      code: 'E',
      title: 'Management',
      rows: rows([
        row(F.approver),
        row(F.owner),
        row(F.responsible),
        row(F.contact),
        row(F.outsideContacts),
        { id: F.requester, label: 'Requester', value: requester },
        { label: 'Subitems', value: subitemsText(type, data) },
        // Contacts nobody can reach yet: the team follows up, the request is sent either way.
        ...contactFollowUps(data.values).map((task) => ({ label: 'Follow-up', value: task })),
        // Answers to the PM agent's questions, so the team sees them with the brief.
        ...(data.pm?.answered ?? []).map((a, i) => ({
          label: `PM · ${PM_SKILLS.find((s) => s.id === a.skill)?.name ?? a.skill}${i ? ` (${i + 1})` : ''}`,
          value: `${a.question}\n${a.answer}`,
        })),
      ]),
    },
  ];
}
