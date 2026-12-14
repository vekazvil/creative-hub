import type { StartItem } from '@creative-hub/core';

/*
 * What the team is waiting on, for a request sent with details still missing: as a comment on
 * the project's Monday item and as a message in its Slack channel.
 */

const esc = (value: string) =>
  value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

export function missingInfoHtml(items: readonly StartItem[]): string {
  return [
    '<p><strong>Waiting on info from the requester.</strong> The work cannot start until these arrive; the timeline counts from the day they do.</p>',
    `<ul>${items.map((i) => `<li>${esc(i.label)}</li>`).join('')}</ul>`,
    '<p>Sent by Creative Hub.</p>',
  ].join('');
}

export function missingInfoSlack(items: readonly StartItem[]): string {
  return [
    ':hourglass_flowing_sand: *Waiting on info from the requester.* We cannot start until these arrive:',
    ...items.map((i) => `• ${i.label}`),
  ].join('\n');
}

/** The comment written when the last item arrived, with the dates suggested to the PM. */
export function infoCompleteHtml(suggestion?: {
  firstDraft?: string;
  finalFiles?: string;
  workingDays: number;
}): string {
  const dates = suggestion
    ? `<p>The info took ${suggestion.workingDays} working ${suggestion.workingDays === 1 ? 'day' : 'days'} to arrive. Suggested dates, for the project manager to confirm: ${[
        suggestion.firstDraft && `first draft ${esc(suggestion.firstDraft)}`,
        suggestion.finalFiles && `final files ${esc(suggestion.finalFiles)}`,
      ]
        .filter(Boolean)
        .join(', ')}.</p>`
    : '';
  return `<p><strong>All the info is in.</strong> The work can start.</p>${dates}<p>Sent by Creative Hub.</p>`;
}
