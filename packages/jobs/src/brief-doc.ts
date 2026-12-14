import { F, type BriefRow, type BriefSection } from '@creative-hub/core';

/*
 * The project's brief as a Google Doc, in the layout of the team's own template ("Template
 * document for zapier"): the project title, then nine sections, each under a line across the
 * page with a bold heading and plain text below. Summary, objectives (numbered), deliverables,
 * deadline, audience, key message, references, suggested subtasks, then every answer in full.
 * Written as HTML; Drive converts it to a Doc on upload.
 */

export const GOOGLE_DOC_MIME = 'application/vnd.google-apps.document';

/** Row id of the "First draft and final files" line in the brief. */
const DATES_ROW = 'dates';

const esc = (value: string) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

const text = (value: string) => (value.trim() ? esc(value.trim()).replaceAll('\n', '<br>') : '—');

/** Rows as lines, "Label: value", as the template shows plain text under each heading. */
const lines = (rows: readonly BriefRow[]) =>
  rows.length
    ? rows
        .map((r) => `<p style="margin:0 0 3pt"><b>${esc(r.label)}:</b> ${text(r.value)}</p>`)
        .join('')
    : '<p>—</p>';

/** The objective as a numbered list, one point per line the requester wrote. */
const numbered = (value: string) => {
  const points = value
    .split('\n')
    .map((line) => line.replace(/^\s*(?:\d{1,2}[.)]|[-•*])\s+/, '').trim())
    .filter(Boolean);
  return points.length
    ? `<ol>${points.map((point) => `<li>${esc(point)}</li>`).join('')}</ol>`
    : '<p>—</p>';
};

const H1 = 'font-size:17pt;font-weight:bold;margin:0 0 8pt';
const H2 = 'font-size:12pt;font-weight:bold;margin:6pt 0 4pt';
const H3 = 'font-size:10pt;font-weight:bold;margin:8pt 0 3pt';
/** One section of the template: a line across the page, the heading, then its text. */
const block = (heading: string, body: string) => `<hr><h2 style="${H2}">${heading}</h2>${body}`;

export function briefDocHtml(opts: {
  project: { number: string; name: string };
  brief: readonly BriefSection[];
  /** Process steps as they are created on the Monday item. */
  subtasks: readonly string[];
  /** Shown when there are no subtasks, e.g. website work. */
  subtasksNote?: string;
}): string {
  const { project, brief, subtasks, subtasksNote } = opts;
  const section = (code: BriefSection['code']) => brief.find((s) => s.code === code)?.rows ?? [];
  const all = brief.flatMap((s) => s.rows);
  const pick = (...ids: string[]) =>
    ids.flatMap((id) => {
      const row = all.find((r) => r.id === id);
      return row ? [row] : [];
    });
  const answer = (id: string) => `<p>${text(pick(id)[0]?.value ?? '')}</p>`;

  const summary = [
    ...section('A'),
    ...pick(F.requester, F.approver, F.owner, F.responsible, F.contact),
  ];
  const references = pick(F.links, F.files, F.budget, F.freedom);
  const parts = [
    `<h1 style="${H1}">📑 PROJECT: ${esc(project.number)} — ${esc(project.name)}</h1>`,
    block('📝 Project Summary', lines(summary)),
    block('🎯 Objectives', numbered(pick(F.objective)[0]?.value ?? '')),
    block('📦 Deliverables', lines(section('C'))),
    block('⏰ Deadline', lines(pick(DATES_ROW, F.typeDate))),
    block('👥 Target Audience', answer(F.audience)),
    block('💡 Key Message / Creative Idea', answer(F.message)),
    block('🔗 References &amp; Links', lines(references)),
    block(
      '🗂️ Suggested Subtasks',
      subtasks.length
        ? `<ul>${subtasks.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>`
        : `<p>${text(subtasksNote ?? '')}</p>`,
    ),
    block(
      '✨ Full Briefing Text',
      brief
        .map((s) => `<h3 style="${H3}">${esc(s.code)}. ${esc(s.title)}</h3>${lines(s.rows)}`)
        .join(''),
    ),
  ];
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(
    `${project.number} - Brief`,
  )}</title></head><body style="font-family:Arial;font-size:10pt">${parts.join('')}</body></html>`;
}
