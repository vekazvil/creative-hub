import {
  getMondayBoard,
  readMondayBoardItems,
  type AiClient,
  type AiUsage,
} from '@creative-hub/connectors';
import {
  brandCodeFromItemName,
  classifyPastWork,
  normalizeBrandText,
  pastWorkBrief,
  pastWorkFactsInstructions,
  pastWorkFactsSchema,
  pastWorkTitle,
} from '@creative-hub/core';
import { schema, type Database } from '@creative-hub/db';
import { and, eq, isNotNull, lt, sql } from 'drizzle-orm';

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
    { withUpdates: true },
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
    const brief = pastWorkBrief(it.updates, it.subitems);
    return {
      mondayItemId: it.id,
      name: it.name.trim(),
      brandCode:
        brandCodeFromItemName(it.name) ??
        brandByName.get(normalizeBrandText(col(it, ids.brand)?.text ?? '')) ??
        null,
      brandLabel: col(it, ids.brand)?.text.trim() || null,
      category,
      workType: classifyPastWork(category, it.name, brief),
      groupTitle: it.groupTitle || null,
      statusLabel: col(it, ids.status)?.text.trim() || null,
      draftDue: isoDate(col(it, ids.draft)?.text),
      finalDeadline: isoDate(col(it, ids.final)?.text),
      mondayCreatedAt: it.createdAt ? new Date(it.createdAt) : null,
      deliverableUrl: linkUrl(col(it, ids.deliverable)?.value ?? null),
      driveUrl: linkUrl(col(it, ids.drive)?.value ?? null),
      brief,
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

/** Briefs read in one go, and how many at once; the rest waits for the next run. */
const FACTS_BATCH = 24;
const FACTS_PARALLEL = 4;
let extracting = false;

/**
 * Reads the specs out of past projects' briefs with AI and keeps them on `past_work.facts`: only
 * briefs that were never read or changed on the board since (`facts_of` is the md5 of the brief
 * read), newest projects first, a small batch per call, because it runs after a page view. One
 * AI call per brief. Projects without a work type are skipped: the chat never looks them up.
 */
export async function extractPastWorkFacts(
  db: Database,
  ai: AiClient,
  opts: { limit?: number; onUsage?: (usage: AiUsage) => unknown } = {},
): Promise<{ read: number; failed: number; left: number }> {
  if (ai.isFake || extracting) return { read: 0, failed: 0, left: 0 };
  extracting = true;
  try {
    const pending = and(
      isNotNull(pastWork.brief),
      isNotNull(pastWork.workType),
      sql`${pastWork.factsOf} is distinct from md5(${pastWork.brief})`,
    );
    const rows = await db
      .select({
        id: pastWork.mondayItemId,
        name: pastWork.name,
        category: pastWork.category,
        brief: pastWork.brief,
      })
      .from(pastWork)
      .where(pending)
      .orderBy(
        sql`coalesce(${pastWork.finalDeadline}::timestamptz, ${pastWork.mondayCreatedAt}) desc nulls last`,
      )
      .limit(opts.limit ?? FACTS_BATCH);
    let read = 0;
    let failed = 0;
    const one = async (row: (typeof rows)[number]) => {
      const brief = row.brief!;
      try {
        const res = await ai.structured({
          name: 'past_work_facts',
          instructions: pastWorkFactsInstructions(),
          messages: [
            {
              role: 'user',
              content: `Project: ${pastWorkTitle(row.name)}${row.category ? `\nCategory: ${row.category}` : ''}\n\n${brief}`,
            },
          ],
          schema: pastWorkFactsSchema,
        });
        await opts.onUsage?.(res.usage);
        // Only if the brief is still the one that was read.
        await db
          .update(pastWork)
          .set({ facts: res.data, factsOf: sql`md5(${brief})` })
          .where(and(eq(pastWork.mondayItemId, row.id), eq(pastWork.brief, brief)));
        read++;
      } catch (error) {
        failed++;
        console.error('[past-work] facts failed', row.id, error);
      }
    };
    for (let i = 0; i < rows.length; i += FACTS_PARALLEL)
      await Promise.all(rows.slice(i, i + FACTS_PARALLEL).map(one));
    const [left] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(pastWork)
      .where(pending);
    return { read, failed, left: left?.n ?? 0 };
  } finally {
    extracting = false;
  }
}
