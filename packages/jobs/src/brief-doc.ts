import { F, type BriefRow, type BriefSection } from '@creative-hub/core';

/*
 * The project's brief as a Google Doc, in the layout the team already reads: summary,
 * objectives, deliverables, deadline, audience, key message, references, suggested subtasks,
 * then every answer in full. Written as HTML; Drive converts it to a Doc on upload.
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

const table = (rows: readonly BriefRow[]) =>
  rows.length
    ? `<table>${rows
        .map(
          (r) =>
            `<tr><td style="width:170pt"><b>${esc(r.label)}</b></td><td>${text(r.value)}</td></tr>`,
        )
        .join('')}</table>`
    : '<p>—</p>';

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
    `<h1>📑 PROJECT: ${esc(project.number)} — ${esc(project.name)}</h1>`,
    '<h2>📝 Project Summary</h2>',
    table(summary),
    '<h2>🎯 Objectives</h2>',
    answer(F.objective),
    '<h2>📦 Deliverables</h2>',
    table(section('C')),
    '<h2>⏰ Deadline</h2>',
    table(pick(DATES_ROW, F.typeDate)),
    '<h2>👥 Target Audience</h2>',
    answer(F.audience),
    '<h2>💡 Key Message / Creative Idea</h2>',
    answer(F.message),
    '<h2>🔗 References &amp; Links</h2>',
    table(references),
    '<h2>🗂️ Suggested Subtasks</h2>',
    subtasks.length
      ? `<ul>${subtasks.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>`
      : `<p>${text(subtasksNote ?? '')}</p>`,
    '<h2>✨ Full Briefing Text</h2>',
    ...brief.flatMap((s) => [`<h3>${esc(s.code)}. ${esc(s.title)}</h3>`, table(s.rows)]),
  ];
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(
    `${project.number} - Brief`,
  )}</title></head><body style="font-family:Arial;font-size:11pt">${parts.join('')}</body></html>`;
}
