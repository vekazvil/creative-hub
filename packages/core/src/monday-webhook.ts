/**
 * Monday's webhooks: what the board tells us when something changes there, so the app reads
 * that item right away instead of waiting for the next scheduled read.
 */

/**
 * The events one board is subscribed to (one webhook each). Everything that changes what the
 * app shows: columns, name, group, comments, and the same on subitems. The deleted and
 * archived ones are only heard, so the item drops out of the open list: the app itself never
 * deletes or archives on Monday.
 */
export const MONDAY_WEBHOOK_EVENTS = [
  'change_column_value',
  'change_name',
  'create_item',
  'item_moved_to_any_group',
  'item_archived',
  'item_deleted',
  'item_restored',
  'create_update',
  'edit_update',
  'create_subitem',
  'change_subitem_column_value',
  'change_subitem_name',
  'create_subitem_update',
] as const;

export type MondayWebhookEvent = (typeof MONDAY_WEBHOOK_EVENTS)[number];

export type MondayWebhookRead =
  /** Monday checking the address when the webhook is added: answered with the same token. */
  | { kind: 'challenge'; challenge: string }
  | {
      kind: 'event';
      /** The board the item is on; for a subitem, its parent's board. */
      boardId: string;
      /** The item to read again; for a subitem, its parent. */
      itemId: string;
      type: string;
    }
  | { kind: 'unknown' };

const id = (value: unknown): string | null =>
  (typeof value === 'number' && Number.isFinite(value)) ||
  (typeof value === 'string' && /^\d{1,20}$/.test(value))
    ? String(value)
    : null;

/** Reads what Monday posted. Anything that is not a challenge or an item event is "unknown". */
export function readMondayWebhook(body: unknown): MondayWebhookRead {
  if (!body || typeof body !== 'object') return { kind: 'unknown' };
  const b = body as { challenge?: unknown; event?: unknown };
  if (typeof b.challenge === 'string' && b.challenge.length <= 500)
    return { kind: 'challenge', challenge: b.challenge };
  if (!b.event || typeof b.event !== 'object') return { kind: 'unknown' };
  const e = b.event as Record<string, unknown>;
  // A subitem lives on its own board: the app knows its parent and the parent's board.
  const itemId = id(e.parentItemId) ?? id(e.pulseId) ?? id(e.itemId);
  const boardId = id(e.parentItemBoardId) ?? id(e.boardId);
  if (!itemId || !boardId) return { kind: 'unknown' };
  return { kind: 'event', boardId, itemId, type: typeof e.type === 'string' ? e.type : '' };
}

/** The events of the list a board has no webhook for yet at this address. */
export function missingWebhookEvents(existing: readonly { event: string }[]): MondayWebhookEvent[] {
  const have = new Set(existing.map((w) => w.event));
  return MONDAY_WEBHOOK_EVENTS.filter((event) => !have.has(event));
}
