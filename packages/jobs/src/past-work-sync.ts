import { getMondayBoard, readMondayBoardItems } from '@creative-hub/connectors';
import { brandCodeFromItemName, classifyPastWork, normalizeBrandText } from '@creative-hub/core';
import { schema, type Database } from '@creative-hub/db';
import { lt, sql } from 'drizzle-orm';

import { COL } from './monday-project';

const { pastWork, brands } = schema;

const DELIVERABLE_COL = '🔗 Deliverable Link';
/** The copy is read again from Monday when it is older than this. */
export const PAST_WORK_STALE_MS = 6 * 60 * 60_000;

const linkUrl = (value: string | null) => {
  try {
    const url = value ? (JSON.parse(value) as { url?: string }).url : undefined;
    return url && /^https?:\/\//.test(url) ? url : null;
  } catch {
    return null;
  }
};
const isoDate = (text: string | undefined) => /^\d{4}-\d{2}-\d{2}/.exec(text ?? '')?.[0] ?? null;

/** When the copy was last read, or null if never. */
export async function pastWorkSyncedAt(db: Database): Promise<Date | null> {
  const [row] = await db.select({ at: sql<Date | null>`max(${pastWork.syncedAt})` }).from(pastWork);
  return row?.at ? new Date(row.at) : null;
}

/**
 * Copies the Master Board's items into `past_work` (read only on Monday). Columns are found by
 * title, so the same code works on any copy of the board. Items gone from the board drop out.
 */
export async function syncPastWork(db: Database, boardId: string) {
  const board = await getMondayBoard(boardId);
  const colId = (title: string) => board.columns.find((c) => c.title === title)?.id;
  const ids = {
    category: colId(COL.category),
    brand: colId(COL.brand),
    status: colId(COL.status),
    final: colId(COL.finalDeadline),
    draft: colId(COL.draftDue),
    deliverable: colId(DELIVERABLE_COL),
    drive: colId(COL.drive),
  };
  const items = await readMondayBoardItems(
    boardId,
    Object.values(ids).filter((v): v is string => !!v),
  );
  // Their Brand label to our brand code, for items without a project number in the name.
  const brandByName = new Map(
    (await db.select({ code: brands.code, name: brands.name }).from(brands)).map((b) => [
      normalizeBrandText(b.name),
      b.code,
    ]),
  );
  const at = new Date();
  const col = (it: (typeof items)[number], id?: string) => (id ? it.columns[id] : undefined);
  const rows = items.map((it) => {
    const category = col(it, ids.category)?.text.trim() || null;
    return {
      mondayItemId: it.id,
      name: it.name.trim(),
      brandCode:
        brandCodeFromItemName(it.name) ??
        brandByName.get(normalizeBrandText(col(it, ids.brand)?.text ?? '')) ??
        null,
      brandLabel: col(it, ids.brand)?.text.trim() || null,
      category,
      workType: classifyPastWork(category, it.name),
      groupTitle: it.groupTitle || null,
      statusLabel: col(it, ids.status)?.text.trim() || null,
      draftDue: isoDate(col(it, ids.draft)?.text),
      finalDeadline: isoDate(col(it, ids.final)?.text),
      mondayCreatedAt: it.createdAt ? new Date(it.createdAt) : null,
      deliverableUrl: linkUrl(col(it, ids.deliverable)?.value ?? null),
      driveUrl: linkUrl(col(it, ids.drive)?.value ?? null),
      syncedAt: at,
    };
  });
  for (let i = 0; i < rows.length; i += 200) {
    const chunk = rows.slice(i, i + 200);
    await db
      .insert(pastWork)
      .values(chunk)
      .onConflictDoUpdate({
        target: pastWork.mondayItemId,
        set: Object.fromEntries(
          Object.keys(chunk[0]!)
            .filter((k) => k !== 'mondayItemId')
            .map((k) => [k, sql.raw(`excluded.${toSnake(k)}`)]),
        ),
      });
  }
  // Our copy only: items that are no longer on the board.
  await db.delete(pastWork).where(lt(pastWork.syncedAt, at));
  return { items: rows.length };
}

const toSnake = (k: string) => k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
