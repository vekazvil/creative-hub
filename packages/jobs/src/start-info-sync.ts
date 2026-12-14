import {
  changeMondayColumns,
  createMondayUpdate,
  getMondayBoard,
  readMondayItems,
} from '@creative-hub/connectors';

import { infoCompleteHtml } from './missing-info';
import { COL, STATUS_MISSING_INFO, STATUS_PLANNING } from './monday-project';

/*
 * What a request sent with details missing writes on its Monday item afterwards: a comment
 * when info arrives, the status back to Planning when all of it is in, and the dates the
 * project manager confirmed. Each change is made only while the board still shows what
 * Creative Hub wrote there: what the team changed by hand is theirs.
 */

const esc = (value: string) =>
  value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

/** Info arrived for an item: say what, and when it is all in, let the work start. */
export async function mondayInfoArrived(opts: {
  boardId: string;
  itemId: string;
  arrived: readonly string[];
  /** Who sent it, as shown in the comment. */
  by: string;
  complete: boolean;
  suggestion?: { firstDraft?: string; finalFiles?: string; workingDays: number };
}) {
  if (opts.arrived.length)
    await createMondayUpdate(
      opts.itemId,
      `<p><strong>Info arrived</strong> from ${esc(opts.by)}:</p><ul>${opts.arrived
        .map((label) => `<li>${esc(label)}</li>`)
        .join('')}</ul><p>The brief in Creative Hub has it. Sent by Creative Hub.</p>`,
    );
  if (!opts.complete) return { status: false };
  let status = false;
  const [item] = await readMondayItems([opts.itemId]);
  // Still "Missing Info" as we set it: back to Planning. Anything else the team chose.
  if (item?.columns[COL.status] === STATUS_MISSING_INFO) {
    const board = await getMondayBoard(opts.boardId);
    const column = board.columns.find((c) => c.title === COL.status)?.id;
    if (column) {
      await changeMondayColumns(opts.boardId, opts.itemId, {
        [column]: { label: STATUS_PLANNING },
      });
      status = true;
    }
  }
  await createMondayUpdate(opts.itemId, infoCompleteHtml(opts.suggestion));
  return { status };
}

/** The project manager's decision on the suggested dates, written on the item. */
export async function mondayDatesDecided(opts: {
  boardId: string;
  itemId: string;
  accepted: boolean;
  by: string;
  /** The dates the item was made with: a date column is moved only while it still shows these. */
  from: { firstDraft?: string; finalFiles?: string };
  to: { firstDraft?: string; finalFiles?: string };
}) {
  if (!opts.accepted) {
    await createMondayUpdate(
      opts.itemId,
      `<p><strong>Dates stay as they are</strong>, decided by ${esc(opts.by)}. Sent by Creative Hub.</p>`,
    );
    return { moved: [] as string[] };
  }
  const [item] = await readMondayItems([opts.itemId]);
  const board = await getMondayBoard(opts.boardId);
  const values: Record<string, unknown> = {};
  const moved: string[] = [];
  for (const [title, from, to] of [
    [COL.draftDue, opts.from.firstDraft, opts.to.firstDraft],
    [COL.finalDeadline, opts.from.finalFiles, opts.to.finalFiles],
  ] as const) {
    const column = board.columns.find((c) => c.title === title)?.id;
    if (!column || !to || !from || item?.columns[title] !== from) continue;
    values[column] = { date: to };
    moved.push(title);
  }
  if (moved.length) await changeMondayColumns(opts.boardId, opts.itemId, values);
  await createMondayUpdate(
    opts.itemId,
    `<p><strong>New dates confirmed</strong> by ${esc(opts.by)}: ${[
      opts.to.firstDraft && `first draft ${esc(opts.to.firstDraft)}`,
      opts.to.finalFiles && `final files ${esc(opts.to.finalFiles)}`,
    ]
      .filter(Boolean)
      .join(', ')}.${
      moved.length < 2 ? ' A date changed by hand on the board was left as it is.' : ''
    } Sent by Creative Hub.</p>`,
  );
  return { moved };
}
