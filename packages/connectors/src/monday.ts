/*
 * Monday.com over its GraphQL API. For now only reads: who the token belongs to and which
 * boards it can see, so we know the connection works before anything is written there.
 */

const MONDAY_API = 'https://api.monday.com/v2';
const API_VERSION = '2025-04';

export interface MondayBoard {
  id: string;
  name: string;
  workspace: string | null;
  items: number | null;
}

export interface MondayConnection {
  user: { name: string; email: string };
  account: { name: string; slug: string };
  boards: MondayBoard[];
}

export class MondayError extends Error {}

/**
 * HARD RULE: Creative Hub never deletes anything on Monday. It is the client's live data.
 * Any mutation that deletes, archives, clears or removes something is refused here,
 * before it reaches the API. Do not loosen this; ask a person to do such cleanup by hand.
 */
const DESTRUCTIVE = /\b(delete|archive|clear|remove|unsubscribe|disconnect)_?\w*\s*[({]/i;

export function assertNotDestructive(query: string) {
  if (/\bmutation\b/i.test(query) && DESTRUCTIVE.test(query))
    throw new MondayError('Refused: Creative Hub never deletes, archives or clears on Monday.');
}

/** One GraphQL call. Monday answers 200 with `errors` for query problems, so both are checked. */
export async function mondayQuery<T>(
  query: string,
  variables: Record<string, unknown> = {},
  token = process.env.MONDAY_API_TOKEN,
): Promise<T> {
  assertNotDestructive(query);
  if (!token) throw new MondayError('MONDAY_API_TOKEN is not configured');
  const response = await fetch(MONDAY_API, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: token,
      'api-version': API_VERSION,
    },
    body: JSON.stringify({ query, variables }),
  });
  const body = (await response.json().catch(() => null)) as {
    data?: T;
    errors?: { message: string }[];
    error_message?: string;
  } | null;
  const problem =
    body?.errors?.map((e) => e.message).join('; ') ||
    body?.error_message ||
    (!response.ok ? `HTTP ${response.status}` : undefined);
  if (problem || !body?.data) throw new MondayError(`Monday API: ${problem ?? 'empty response'}`);
  return body.data;
}

/** Read-only check: the token's user and account, and the boards it can see. */
export async function checkMondayConnection(token?: string): Promise<MondayConnection> {
  const data = await mondayQuery<{
    me: { name: string; email: string; account: { name: string; slug: string } };
    boards: {
      id: string;
      name: string;
      items_count: number | null;
      workspace: { name: string } | null;
    }[];
  }>(
    `query {
      me { name email account { name slug } }
      boards(limit: 100, state: active, order_by: used_at) {
        id name items_count workspace { name }
      }
    }`,
    {},
    token,
  );
  return {
    user: { name: data.me.name, email: data.me.email },
    account: data.me.account,
    boards: data.boards.map((b) => ({
      id: b.id,
      name: b.name,
      workspace: b.workspace?.name ?? null,
      items: b.items_count,
    })),
  };
}

export interface MondayBoardShape {
  id: string;
  groups: { id: string; title: string }[];
  columns: { id: string; title: string; type: string }[];
}

/** Groups and columns of a board, to find them by title. */
export async function getMondayBoard(boardId: string): Promise<MondayBoardShape> {
  const d = await mondayQuery<{ boards: MondayBoardShape[] }>(
    `query($b:[ID!]){ boards(ids:$b){ id groups{ id title } columns{ id title type } } }`,
    { b: [boardId] },
  );
  const board = d.boards[0];
  if (!board) throw new MondayError(`Monday board ${boardId} not found or not visible`);
  return board;
}

/** An item on the board with exactly this name, so a retried job finds what it made before. */
export async function findMondayItemByName(boardId: string, name: string) {
  const d = await mondayQuery<{
    items_page_by_column_values: { items: { id: string; name: string }[] };
  }>(
    `query($b:ID!, $n:String!){ items_page_by_column_values(board_id:$b, limit:5, columns:[{column_id:"name", column_values:[$n]}]){ items{ id name } } }`,
    { b: boardId, n: name },
  );
  return d.items_page_by_column_values.items.find((i) => i.name === name);
}

export async function createMondayItem(opts: {
  boardId: string;
  groupId?: string;
  name: string;
  columnValues: Record<string, unknown>;
}) {
  const d = await mondayQuery<{ create_item: { id: string } }>(
    `mutation($b:ID!, $g:String, $n:String!, $v:JSON!){ create_item(board_id:$b, group_id:$g, item_name:$n, column_values:$v){ id } }`,
    {
      b: opts.boardId,
      g: opts.groupId ?? null,
      n: opts.name,
      v: JSON.stringify(opts.columnValues),
    },
  );
  return d.create_item.id;
}

export async function listMondaySubitems(itemId: string) {
  const d = await mondayQuery<{ items: { subitems: { id: string; name: string }[] | null }[] }>(
    `query($i:[ID!]){ items(ids:$i){ subitems{ id name } } }`,
    { i: [itemId] },
  );
  return d.items[0]?.subitems ?? [];
}

export async function createMondaySubitem(parentItemId: string, name: string) {
  const d = await mondayQuery<{ create_subitem: { id: string } }>(
    `mutation($p:ID!, $n:String!){ create_subitem(parent_item_id:$p, item_name:$n){ id } }`,
    { p: parentItemId, n: name },
  );
  return d.create_subitem.id;
}

/**
 * A comment (update) on an item, e.g. the requester's feedback at close. Adds only; the body is
 * simple HTML. Returns the id of the update.
 */
export async function createMondayUpdate(itemId: string, body: string) {
  const d = await mondayQuery<{ create_update: { id: string } }>(
    `mutation($i:ID!, $b:String!){ create_update(item_id:$i, body:$b){ id } }`,
    { i: itemId, b: body },
  );
  return d.create_update.id;
}

/**
 * Sets columns on an item that exists (status, dates), in Monday's column_values format, by
 * column id. Changes values only; labels the column does not have are not created.
 */
export async function changeMondayColumns(
  boardId: string,
  itemId: string,
  columnValues: Record<string, unknown>,
) {
  const d = await mondayQuery<{ change_multiple_column_values: { id: string } | null }>(
    `mutation($b:ID!, $i:ID!, $v:JSON!){ change_multiple_column_values(board_id:$b, item_id:$i, column_values:$v, create_labels_if_missing:false){ id } }`,
    { b: boardId, i: itemId, v: JSON.stringify(columnValues) },
  );
  if (!d.change_multiple_column_values) throw new MondayError('Monday did not change the item');
  return d.change_multiple_column_values.id;
}

/** Monday user ids for these emails; unknown emails are left out. */
export async function findMondayUserIds(emails: string[]) {
  if (!emails.length) return new Map<string, number>();
  const d = await mondayQuery<{ users: { id: string; email: string }[] }>(
    `query($e:[String]){ users(emails:$e){ id email } }`,
    { e: emails },
  );
  return new Map(d.users.map((u) => [u.email.toLowerCase(), Number(u.id)]));
}

type Col2 = { text: string | null; column: { title: string } };

export interface MondayItemRead {
  id: string;
  /** The item's name as shown on the board. */
  name: string;
  groupTitle: string;
  /** Column text by column title, as shown on the board. */
  columns: Record<string, string>;
  /** Status columns by title: the colour of the label that is set, e.g. "#fdab3d". */
  statusColors: Record<string, string>;
  /** People columns by title: the Monday user ids in it, in the order shown (teams left out). */
  peopleIds: Record<string, string[]>;
  /** The board's time tracker: seconds logged so far and whether a timer is running now. */
  timeTracking: { seconds: number; running: boolean } | null;
  /** Newest first. Author null for automations. */
  updates: { id: string; at: string; author: string | null; text: string }[];
  /** The item's steps, with the label of their status column. */
  subitems: { id: string; name: string; status: string | null }[];
}

/** Read only: group, column texts and latest updates of up to 100 items. */
export async function readMondayItems(itemIds: string[]): Promise<MondayItemRead[]> {
  if (!itemIds.length) return [];
  const d = await mondayQuery<{
    items: {
      id: string;
      name: string;
      group: { title: string } | null;
      column_values: {
        text: string | null;
        column: { title: string };
        duration?: number | null;
        running?: boolean | null;
        label_style?: { color: string | null } | null;
        persons_and_teams?: { id: string; kind: string }[] | null;
      }[];
      updates: {
        id: string;
        created_at: string;
        text_body: string | null;
        creator: { name: string } | null;
      }[];
      subitems?: { id: string; name: string; column_values: Col2[] }[] | null;
    }[];
  }>(
    `query($i:[ID!]){ items(ids:$i, limit:100){ id name group{ title } column_values{ text column{ title } ... on TimeTrackingValue { duration running } ... on StatusValue { label_style{ color } } ... on PeopleValue { persons_and_teams{ id kind } } } updates(limit:10){ id created_at text_body creator{ name } } subitems{ id name column_values{ text column{ title } } } } }`,
    { i: itemIds.slice(0, 100) },
  );
  return d.items.map((it) => ({
    id: it.id,
    name: it.name,
    groupTitle: it.group?.title ?? '',
    columns: Object.fromEntries(it.column_values.map((c) => [c.column.title, c.text ?? ''])),
    statusColors: Object.fromEntries(
      it.column_values.flatMap((c) =>
        c.label_style?.color ? [[c.column.title, c.label_style.color]] : [],
      ),
    ),
    peopleIds: Object.fromEntries(
      it.column_values.flatMap((c) =>
        c.persons_and_teams
          ? [
              [
                c.column.title,
                c.persons_and_teams.filter((p) => p.kind === 'person').map((p) => String(p.id)),
              ],
            ]
          : [],
      ),
    ),
    timeTracking: (() => {
      const t = it.column_values.find((c) => typeof c.duration === 'number');
      return t ? { seconds: t.duration!, running: !!t.running } : null;
    })(),
    updates: it.updates.map((u) => ({
      id: u.id,
      at: u.created_at,
      author: u.creator?.name ?? null,
      text: u.text_body ?? '',
    })),
    subitems: (it.subitems ?? []).map((sub) => ({
      id: sub.id,
      name: sub.name,
      status: sub.column_values.find((c) => /status/i.test(c.column.title))?.text?.trim() || null,
    })),
  }));
}

export interface MondayBoardItem {
  id: string;
  name: string;
  createdAt: string;
  groupTitle: string;
  /** By column id: the text shown and the raw value (JSON string, e.g. a link's url). */
  columns: Record<string, { text: string; value: string | null }>;
  /** With `withUpdates`: the item's updates, oldest first, and the names of its subitems. */
  updates: { text: string; createdAt: string }[];
  subitems: string[];
}

/**
 * Read only: every item of a board with the given columns. With `withUpdates` also each item's
 * updates and subitem names, in smaller pages because Monday counts those as more work.
 */
export async function readMondayBoardItems(
  boardId: string,
  columnIds: string[],
  { maxItems = 5_000, withUpdates = false }: { maxItems?: number; withUpdates?: boolean } = {},
): Promise<MondayBoardItem[]> {
  type Page = {
    cursor: string | null;
    items: {
      id: string;
      name: string;
      created_at: string;
      group: { title: string } | null;
      column_values: { id: string; text: string | null; value: string | null }[];
      updates?: { text_body: string | null; created_at: string }[];
      subitems?: { name: string }[] | null;
    }[];
  };
  const limit = withUpdates ? 100 : 500;
  const extra = withUpdates ? ' updates(limit:25){ text_body created_at } subitems{ name }' : '';
  const fields = `cursor items{ id name created_at group{ title } column_values(ids:$c){ id text value }${extra} }`;
  const first = await mondayQuery<{ boards: { items_page: Page }[] }>(
    `query($b:[ID!], $c:[String!]){ boards(ids:$b){ items_page(limit:${limit}){ ${fields} } } }`,
    { b: [boardId], c: columnIds },
  );
  const firstPage = first.boards[0]?.items_page;
  if (!firstPage) throw new MondayError(`Monday board ${boardId} not found or not visible`);
  const all = [...firstPage.items];
  let cursor = firstPage.cursor;
  while (cursor && all.length < maxItems) {
    const next: { next_items_page: Page } = await mondayQuery<{ next_items_page: Page }>(
      `query($k:String!, $c:[String!]){ next_items_page(limit:${limit}, cursor:$k){ ${fields} } }`,
      { k: cursor, c: columnIds },
    );
    all.push(...next.next_items_page.items);
    cursor = next.next_items_page.cursor;
  }
  return all.map((it) => ({
    id: it.id,
    name: it.name,
    createdAt: it.created_at,
    groupTitle: it.group?.title ?? '',
    columns: Object.fromEntries(
      it.column_values.map((c) => [c.id, { text: c.text ?? '', value: c.value }]),
    ),
    updates: (it.updates ?? [])
      .map((u) => ({ text: (u.text_body ?? '').trim(), createdAt: u.created_at }))
      .filter((u) => u.text)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    subitems: (it.subitems ?? []).map((s) => s.name.trim()).filter(Boolean),
  }));
}

export interface MondayPerson {
  id: string;
  name: string;
  /** A small photo; null when the person has none. The link is signed and stops working later. */
  photoUrl: string | null;
}

/** Read only: names and small photos of these Monday users. Unknown ids are left out. */
export async function readMondayPeople(userIds: string[]): Promise<MondayPerson[]> {
  const ids = [...new Set(userIds)].slice(0, 200);
  if (!ids.length) return [];
  const d = await mondayQuery<{
    users: { id: string; name: string; photo_thumb_small: string | null }[];
  }>(`query($i:[ID!]){ users(ids:$i, limit:200){ id name photo_thumb_small } }`, { i: ids });
  return d.users.map((u) => ({
    id: String(u.id),
    name: u.name,
    // Monday gives everyone a grey placeholder; initials say more than that.
    photoUrl:
      u.photo_thumb_small && !/dapulse_default/i.test(u.photo_thumb_small)
        ? u.photo_thumb_small
        : null,
  }));
}

export interface MondayUser {
  id: string;
  name: string;
  email: string;
  title: string | null;
}

/** Read only: the account's active people (no guests), with their title. */
export async function listMondayUsers(): Promise<MondayUser[]> {
  const d = await mondayQuery<{
    users: {
      id: string;
      name: string;
      email: string;
      title: string | null;
      enabled: boolean;
      is_guest: boolean;
    }[];
  }>(`query{ users(limit:500, kind:non_guests){ id name email title enabled is_guest } }`);
  return d.users
    .filter((u) => u.enabled && !u.is_guest && u.email)
    .map((u) => ({ id: u.id, name: u.name, email: u.email.toLowerCase(), title: u.title || null }));
}

export interface MondayWorkColumn {
  title: string;
  type: string;
  text: string;
  /** People columns: the Monday user ids in it (teams left out). */
  peopleIds: string[];
}

export interface MondayWorkItem {
  id: string;
  name: string;
  url: string | null;
  groupTitle: string;
  updatedAt: string | null;
  columns: MondayWorkColumn[];
  /** Newest first. Author null for automations. */
  updates: { at: string; author: string | null; text: string }[];
  /** In board order: the steps of the work (Copy, Design, Review, Deployment…). */
  subitems: { id: string; name: string; columns: MondayWorkColumn[] }[];
}

/**
 * Read only: the items of a board that are still being worked on (every group except the ones
 * whose title matches `skipGroups`), each with its columns, people, last updates and subitems.
 * For "what is on my plate and who am I waiting on".
 */
export async function readMondayWork(
  boardId: string,
  opts: { skipGroups?: RegExp; maxItems?: number } = {},
): Promise<MondayWorkItem[]> {
  const { skipGroups = /delivered|emailed items/i, maxItems = 600 } = opts;
  type Col = {
    text: string | null;
    type: string;
    column: { title: string };
    persons_and_teams?: { id: string; kind: string }[] | null;
  };
  type Item = {
    id: string;
    name: string;
    url: string | null;
    updated_at: string | null;
    group: { title: string } | null;
    column_values: Col[];
    updates: { created_at: string; text_body: string | null; creator: { name: string } | null }[];
    subitems: { id: string; name: string; column_values: Col[] }[] | null;
  };
  type Page = { cursor: string | null; items: Item[] };
  const cols = `column_values{ text type column{ title } ... on PeopleValue { persons_and_teams{ id kind } } }`;
  const fields = `cursor items{ id name url updated_at group{ title } ${cols} updates(limit:2){ created_at text_body creator{ name } } subitems{ id name ${cols} } }`;

  const g = await mondayQuery<{ boards: { groups: { id: string; title: string }[] }[] }>(
    `query($b:[ID!]){ boards(ids:$b){ groups{ id title } } }`,
    { b: [boardId] },
  );
  const board = g.boards[0];
  if (!board) throw new MondayError(`Monday board ${boardId} not found or not visible`);
  const groupIds = board.groups.filter((x) => !skipGroups.test(x.title)).map((x) => x.id);

  // The groups are read side by side: one after the other took over ten seconds on the real board.
  const perGroup = await Promise.all(
    groupIds.map(async (groupId) => {
      const items: Item[] = [];
      const first = await mondayQuery<{ boards: { groups: { items_page: Page }[] }[] }>(
        `query($b:[ID!], $g:[String!]){ boards(ids:$b){ groups(ids:$g){ items_page(limit:50){ ${fields} } } } }`,
        { b: [boardId], g: [groupId] },
      );
      const page = first.boards[0]?.groups[0]?.items_page;
      if (!page) return items;
      items.push(...page.items);
      let cursor = page.cursor;
      while (cursor && items.length < maxItems) {
        const next: { next_items_page: Page } = await mondayQuery<{ next_items_page: Page }>(
          `query($k:String!){ next_items_page(limit:50, cursor:$k){ ${fields} } }`,
          { k: cursor },
        );
        items.push(...next.next_items_page.items);
        cursor = next.next_items_page.cursor;
      }
      return items;
    }),
  );
  const all = perGroup.flat().slice(0, maxItems);
  const columns = (list: Col[]): MondayWorkColumn[] =>
    list.map((c) => ({
      title: c.column.title,
      type: c.type,
      text: c.text ?? '',
      peopleIds: (c.persons_and_teams ?? [])
        .filter((p) => p.kind === 'person')
        .map((p) => String(p.id)),
    }));
  return all.map((it) => ({
    id: it.id,
    name: it.name,
    url: it.url,
    groupTitle: it.group?.title ?? '',
    updatedAt: it.updated_at,
    columns: columns(it.column_values),
    updates: it.updates.map((u) => ({
      at: u.created_at,
      author: u.creator?.name ?? null,
      text: (u.text_body ?? '').trim(),
    })),
    subitems: (it.subitems ?? []).map((s) => ({
      id: s.id,
      name: s.name,
      columns: columns(s.column_values),
    })),
  }));
}

export interface MondayWebhook {
  id: string;
  event: string;
  boardId: string;
}

/** Read only: the webhooks on a board (everyone's, not only ours). */
export async function listMondayWebhooks(boardId: string): Promise<MondayWebhook[]> {
  const d = await mondayQuery<{
    webhooks: { id: string; event: string; board_id: string }[] | null;
  }>(`query($b:ID!){ webhooks(board_id:$b){ id event board_id } }`, { b: boardId });
  return (d.webhooks ?? []).map((w) => ({ id: w.id, event: w.event, boardId: w.board_id }));
}

/**
 * Adds one webhook to a board: Monday will post to `url` when `event` happens there. Monday
 * first posts a challenge to the address and refuses when it is not answered, so the address
 * must be live. Adds only: webhooks are never removed from here.
 */
export async function createMondayWebhook(
  boardId: string,
  url: string,
  event: string,
): Promise<{ id: string }> {
  if (!/^[a-z_]{3,60}$/.test(event)) throw new MondayError(`Not a webhook event: ${event}`);
  const d = await mondayQuery<{ create_webhook: { id: string } | null }>(
    `mutation($b:ID!, $u:String!){ create_webhook(board_id:$b, url:$u, event:${event}){ id } }`,
    { b: boardId, u: url },
  );
  if (!d.create_webhook) throw new MondayError('Monday did not add the webhook');
  return { id: d.create_webhook.id };
}
