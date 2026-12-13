import 'server-only';

import {
  DEFAULT_CAMPAIGN_PIECES,
  merchCatalogSchema,
  storedFormSchema,
  resolveWorkType,
  type RequestFormData,
  type RequestMode,
} from '@creative-hub/core';
import { schema } from '@creative-hub/db';
import {
  and,
  asc,
  count,
  desc,
  eq,
  exists,
  gte,
  ilike,
  inArray,
  isNull,
  lt,
  lte,
  ne,
  notInArray,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import { notFound } from 'next/navigation';
import { z } from 'zod';

import { getDb } from '../db';
import { addDays, PAGE_SIZE, TABS, type RequestFilters, type TabId, type TabView } from './filters';
import { BLOCKED_LABEL, OPEN_GROUPS, OPEN_STATUSES, type OpenGroupId } from './groups';

const {
  requests,
  publicLinks,
  operations,
  projects,
  teamStatuses,
  slackActivity,
  slackSeen,
  notifications,
} = schema;

/** Requests someone may see: they asked for it, sent it, or it came through their public link. */
export function visibleTo(email: string) {
  return or(
    eq(requests.requesterEmail, email),
    eq(requests.submittedByEmail, email),
    inArray(
      requests.publicLinkId,
      getDb()
        .select({ id: publicLinks.id })
        .from(publicLinks)
        .where(eq(publicLinks.createdByEmail, email)),
    ),
  )!;
}

const valuesSchema = z.record(
  z.string(),
  z.union([z.string().max(20_000), z.array(z.string().max(2_000)).max(100)]),
);

export const formDataSchema = z.object({
  values: valuesSchema,
  uploads: z
    .array(
      z.object({
        id: z.string().max(200),
        name: z.string().max(255),
        parentId: z.string().max(200),
        fieldId: z.string().max(200),
        mimeType: z.string().max(200),
        size: z.number().int().nonnegative(),
      }),
    )
    .max(100)
    .optional(),
  pieces: z
    .array(z.object({ type: z.string(), values: valuesSchema }))
    .max(20)
    .optional(),
  notes: z.string().max(20_000).optional(),
  meta: z
    .record(
      z.string(),
      z.object({
        source: z.enum(['chat', 'notes', 'ai']),
        note: z.string().max(500).optional(),
        checked: z.boolean().optional(),
        original: z.string().max(20_000).optional(),
      }),
    )
    .optional(),
  form: storedFormSchema.optional(),
  contact: z.object({ name: z.string().max(200), email: z.string().max(320) }).optional(),
  slackChannel: z.boolean().optional(),
  merch: merchCatalogSchema.optional(),
  pm: z
    .object({
      fingerprint: z.string().max(64),
      questions: z
        .array(
          z.object({
            id: z.string().max(100),
            skill: z.string().max(100),
            question: z.string().max(2_000),
            why: z.string().max(2_000),
            blocking: z.boolean(),
          }),
        )
        .max(20),
      answered: z
        .array(
          z.object({
            skill: z.string().max(100),
            question: z.string().max(2_000),
            answer: z.string().max(2_000),
          }),
        )
        .max(50),
    })
    .optional(),
  assist: z
    .object({
      fingerprint: z.string().max(64),
      summary: z.string().max(4_000),
      rewrites: z
        .array(z.object({ fieldId: z.string().max(200), text: z.string().max(20_000) }))
        .max(20),
    })
    .optional(),
});

export function emptyFormData(typeId: string, notes?: string): RequestFormData {
  return {
    values: {},
    ...(typeId === 'campaign' && {
      pieces: DEFAULT_CAMPAIGN_PIECES.map((type) => ({ type, values: {} })),
    }),
    ...(notes && { notes }),
  };
}

export function readFormData(draft: unknown): RequestFormData {
  const parsed = formDataSchema.safeParse(draft);
  return parsed.success ? (parsed.data as RequestFormData) : { values: {} };
}

/**
 * A request the signed-in user may see (see `visibleTo`), or a sent one a notification sent
 * them to (the person involved, an approver, an admin). Only for opening it: every change to a
 * request needs it to be a draft, and nobody is notified about a draft.
 */
export async function getOwnRequest(id: string, email: string) {
  if (!z.uuid().safeParse(id).success) notFound();
  const [row] = await getDb()
    .select()
    .from(requests)
    .where(
      and(
        eq(requests.id, id),
        or(
          visibleTo(email),
          and(
            ne(requests.status, 'draft'),
            exists(
              getDb()
                .select({ id: notifications.id })
                .from(notifications)
                .where(
                  and(
                    eq(notifications.requestId, requests.id),
                    eq(notifications.recipientEmail, email.toLowerCase()),
                  ),
                ),
            ),
          ),
        ),
      ),
    )
    .limit(1);
  return withType(row);
}

/** A sent request of this email, for a guest signed in on the status page (/track). */
export async function getGuestRequest(id: string, email: string) {
  if (!z.uuid().safeParse(id).success) notFound();
  const [row] = await getDb()
    .select()
    .from(requests)
    .where(
      and(eq(requests.id, id), eq(requests.requesterEmail, email), ne(requests.status, 'draft')),
    )
    .limit(1);
  return withType(row);
}

/** The request's form type, resolved against its draft (a generated form lives there). */
export function withType(row: (typeof requests)['$inferSelect'] | undefined) {
  if (!row) notFound();
  const data = readFormData(row.draft);
  const type = resolveWorkType(row.workType, data);
  if (!type) notFound();
  return { request: row, type, mode: row.mode as RequestMode, data };
}

/** Sender of requests made through the public link, until they give their own details. */
export const PUBLIC_SENDER_EMAIL = 'guest@public-link.local';
export const PUBLIC_SENDER_NAME = 'Guest (public link)';

/** A request started on this public link. The link must be on; the request id is unguessable. */
export async function getPublicRequest(linkId: string, id: string) {
  if (!z.uuid().safeParse(id).success) notFound();
  const [row] = await getDb()
    .select()
    .from(requests)
    .where(and(eq(requests.id, id), eq(requests.publicLinkId, linkId)))
    .limit(1);
  return withType(row);
}

/** Sent requests someone may see, newest first: the ones whose Monday state we show. */
export async function sentRequestIds(email: string) {
  const rows = await getDb()
    .select({ id: requests.id })
    .from(requests)
    .where(and(visibleTo(email), notInArray(requests.status, ['draft', 'cancelled', 'rejected'])))
    .orderBy(desc(requests.submittedAt))
    .limit(100);
  return rows.map((r) => r.id);
}

/** What the card's Slack line needs: the last message in the project channel and who saw it. */
const slackColumns = {
  slackNoticeTs: slackActivity.noticeTs,
  slackAuthor: slackActivity.noticeAuthorName,
  slackSummary: slackActivity.summary,
  slackRequesterLastTs: slackActivity.requesterLastTs,
  slackSeenTs: slackSeen.seenTs,
};
const seenBy = (email: string) =>
  and(eq(slackSeen.requestId, requests.id), eq(slackSeen.email, email.toLowerCase()));

/**
 * A request that came through a public link: the link's name, shown only to the person who
 * made the link, and who filled the form in (the name and email they gave).
 */
/** Who the request's public link was made for, if anyone. Shown to everyone who sees it. */
const reporterName = sql<
  string | null
>`(select r.name from public_links pl join reporters r on r.id = pl.reporter_id where pl.id = ${requests.publicLinkId})`;

const linkColumns = {
  publicLinkLabel: publicLinks.label,
  reporterName,
  sender: sql<{ name?: string; email?: string } | null>`${requests.draft}->'contact'`,
};
const ownLink = (email: string) =>
  and(eq(publicLinks.id, requests.publicLinkId), eq(publicLinks.createdByEmail, email));

/** Drafts and open requests for Home, last touched first. Closed ones are left out. */
export async function listOwnRequests(email: string) {
  return getDb()
    .select({
      id: requests.id,
      title: requests.title,
      workType: requests.workType,
      mode: requests.mode,
      status: requests.status,
      brandCode: requests.brandCode,
      updatedAt: requests.updatedAt,
      submittedAt: requests.submittedAt,
      firstDraftOn: requests.firstDraftOn,
      finalFilesOn: requests.finalFilesOn,
      publicLinkId: requests.publicLinkId,
      ...linkColumns,
      teamPhase: teamStatuses.phase,
      teamStatusLabel: teamStatuses.statusLabel,
      teamStatusColor: teamStatuses.statusColor,
      teamPeople: teamStatuses.people,
      teamPeopleInfo: teamStatuses.peopleInfo,
      teamDraftDue: teamStatuses.draftDue,
      teamFinalDeadline: teamStatuses.finalDeadline,
      teamSummary: teamStatuses.commentSummary,
      teamItemName: teamStatuses.itemName,
      ...slackColumns,
    })
    .from(requests)
    .leftJoin(teamStatuses, eq(teamStatuses.requestId, requests.id))
    .leftJoin(slackActivity, eq(slackActivity.requestId, requests.id))
    .leftJoin(slackSeen, seenBy(email))
    .leftJoin(publicLinks, ownLink(email))
    .where(
      and(
        visibleTo(email),
        notInArray(requests.status, ['cancelled', 'rejected']),
        // Work the team delivered or cancelled on Monday is closed: Archived only.
        sql`coalesce(${teamStatuses.phase}, '') not in ('delivered', 'cancelled')`,
      ),
    )
    .orderBy(desc(requests.updatedAt))
    .limit(200);
}

/** Monday statuses that mean "stuck", as a Postgres regex (same as BLOCKED_LABEL). */
const BLOCKED_RE = BLOCKED_LABEL.source;

/** The request's group on the page, as in `groupOf`: 0 Blocked … 3 In progress. */
const groupRank = sql<number>`case
  when ${requests.status} = 'failed' or coalesce(${teamStatuses.statusLabel}, '') ~* ${BLOCKED_RE} then 0
  when ${requests.status} = 'pending_approval' then 1
  when ${teamStatuses.phase} = 'waiting_on_you' then 2
  else 3 end`;

/**
 * The tab a request belongs to. Archived: not approved, or delivered or cancelled on the team's
 * Monday board. Deleted drafts (cancelled) are in no tab.
 */
const tabOf = sql<string>`case
  when ${requests.status} = 'draft' then 'drafts'
  when ${requests.status} = 'rejected' or ${teamStatuses.phase} in ('delivered', 'cancelled') then 'archived'
  when ${requests.status} in (${sql.join(
    OPEN_STATUSES.map((st) => sql`${st}`),
    sql`, `,
  )}) then 'active'
  end`;

/** Conditions for the filters: work types, brands, the final files date and the search words. */
function filterConditions(f: RequestFilters, today: string, qBrands: string[] = []): SQL[] {
  const c: SQL[] = [];
  if (f.types.length) c.push(inArray(requests.workType, f.types));
  if (f.brands.length) c.push(inArray(requests.brandCode, f.brands));
  if (f.reporters.length)
    c.push(
      sql`${requests.publicLinkId} in (select id from public_links where reporter_id in (${sql.join(
        f.reporters.map((id) => sql`${id}::uuid`),
        sql`, `,
      )}))`,
    );
  if (f.due === 'none') c.push(isNull(requests.finalFilesOn));
  else if (f.due === 'overdue') c.push(lt(requests.finalFilesOn, today));
  else if (f.due) {
    c.push(gte(requests.finalFilesOn, today));
    c.push(lte(requests.finalFilesOn, addDays(today, f.due === 'week' ? 7 : 30)));
  }
  // The words as typed, anywhere in the name (% and _ are looked for as themselves), or a brand
  // whose name holds them.
  if (f.q) {
    const inTitle = ilike(requests.title, `%${f.q.replace(/[\\%_]/g, '\\$&')}%`);
    c.push(qBrands.length ? or(inTitle, inArray(requests.brandCode, qBrands))! : inTitle);
  }
  return c;
}

/** How many of this person's requests are in each tab of My requests (Home's overview). */
export async function ownTabCounts(email: string): Promise<Record<TabId, number>> {
  const rows = await getDb()
    .select({ tab: tabOf, n: count() })
    .from(requests)
    .leftJoin(teamStatuses, eq(teamStatuses.requestId, requests.id))
    .where(and(visibleTo(email), ne(requests.status, 'cancelled')))
    // By position: the same expression with parameters wouldn't match in GROUP BY.
    .groupBy(sql`1`);
  return Object.fromEntries(
    TABS.map((t) => [t.id, rows.find((r) => r.tab === t.id)?.n ?? 0]),
  ) as Record<TabId, number>;
}

/**
 * One page of "My requests", filtered and paged in the database, with the count per tab
 * (under the same filters) and the types and brands the filter menu can offer.
 */
export async function queryOwnRequests(
  email: string,
  opts: {
    tab: TabView;
    filters: RequestFilters;
    page: number;
    today: string;
    /** Brand codes whose name matches the search words. */
    qBrands?: string[];
  },
) {
  const db = getDb();
  const mine = and(visibleTo(email), ne(requests.status, 'cancelled'))!;
  const filtered = and(mine, ...filterConditions(opts.filters, opts.today, opts.qBrands))!;
  const inTab =
    opts.tab === 'all'
      ? and(filtered, sql`${tabOf} is not null`)!
      : and(filtered, sql`${tabOf} = ${opts.tab}`)!;
  // Open requests: most pressing group first, then the nearest deadline, so what matters
  // stays on the first page. Drafts and archived: last touched first.
  const order =
    opts.tab === 'active'
      ? [
          asc(groupRank),
          sql`${requests.finalFilesOn} asc nulls last`,
          desc(requests.updatedAt),
          desc(requests.id),
        ]
      : [desc(requests.updatedAt), desc(requests.id)];

  const [byTabGroup, types, brands, reporterRows] = await Promise.all([
    db
      .select({ tab: tabOf, group: groupRank, n: count() })
      .from(requests)
      .leftJoin(teamStatuses, eq(teamStatuses.requestId, requests.id))
      .where(filtered)
      // By position: the same expressions with parameters wouldn't match in GROUP BY.
      .groupBy(sql`1`, sql`2`),
    db.selectDistinct({ id: requests.workType }).from(requests).where(mine),
    db.selectDistinct({ id: requests.brandCode }).from(requests).where(mine),
    db
      .selectDistinct({ id: schema.reporters.id, name: schema.reporters.name })
      .from(requests)
      .innerJoin(publicLinks, eq(publicLinks.id, requests.publicLinkId))
      .innerJoin(schema.reporters, eq(schema.reporters.id, publicLinks.reporterId))
      .where(mine),
  ]);

  const tabCounts = Object.fromEntries(
    TABS.map((t) => [t.id, byTabGroup.filter((r) => r.tab === t.id).reduce((n, r) => n + r.n, 0)]),
  ) as Record<TabId, number>;
  const groupCounts = Object.fromEntries(
    OPEN_GROUPS.map((g, i) => [
      g.id,
      byTabGroup
        .filter((r) => r.tab === 'active' && Number(r.group) === i)
        .reduce((n, r) => n + r.n, 0),
    ]),
  ) as Record<OpenGroupId, number>;
  const total =
    opts.tab === 'all' ? TABS.reduce((n, t) => n + tabCounts[t.id], 0) : tabCounts[opts.tab];
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(opts.page, pages);

  const rows = await db
    .select({
      id: requests.id,
      title: requests.title,
      workType: requests.workType,
      mode: requests.mode,
      status: requests.status,
      brandCode: requests.brandCode,
      updatedAt: requests.updatedAt,
      submittedAt: requests.submittedAt,
      firstDraftOn: requests.firstDraftOn,
      finalFilesOn: requests.finalFilesOn,
      publicLinkId: requests.publicLinkId,
      ...linkColumns,
      teamPhase: teamStatuses.phase,
      teamStatusLabel: teamStatuses.statusLabel,
      teamStatusColor: teamStatuses.statusColor,
      teamPeople: teamStatuses.people,
      teamPeopleInfo: teamStatuses.peopleInfo,
      teamDraftDue: teamStatuses.draftDue,
      teamFinalDeadline: teamStatuses.finalDeadline,
      teamSummary: teamStatuses.commentSummary,
      teamItemName: teamStatuses.itemName,
      ...slackColumns,
    })
    .from(requests)
    .leftJoin(teamStatuses, eq(teamStatuses.requestId, requests.id))
    .leftJoin(slackActivity, eq(slackActivity.requestId, requests.id))
    .leftJoin(slackSeen, seenBy(email))
    .leftJoin(publicLinks, ownLink(email))
    .where(inTab)
    .orderBy(...order)
    .limit(PAGE_SIZE)
    .offset((page - 1) * PAGE_SIZE);

  return {
    rows,
    total,
    page,
    pages,
    tabCounts,
    /** Open requests per group under the same filters, for the group headings. */
    groupCounts,
    typeIds: types.map((t) => t.id),
    brandCodes: brands.map((b) => b.id).filter((c): c is string => !!c),
    /** Reporters whose links brought in some of these requests. */
    reporters: reporterRows,
  };
}

/** At most this many requests on the calendar and the timeline; far more than anyone has. */
const SCHEDULE_LIMIT = 500;

/**
 * This person's requests for the calendar and the timeline of My requests: every one under the
 * tab and filters (not a page of them), with what is needed to place and colour it.
 */
export async function listOwnSchedule(
  email: string,
  opts: { tab: TabView; filters: RequestFilters; today: string; qBrands?: string[] },
) {
  const mine = and(visibleTo(email), ne(requests.status, 'cancelled'))!;
  const filtered = and(mine, ...filterConditions(opts.filters, opts.today, opts.qBrands))!;
  return getDb()
    .select({
      id: requests.id,
      title: requests.title,
      workType: requests.workType,
      status: requests.status,
      brandCode: requests.brandCode,
      createdAt: requests.createdAt,
      submittedAt: requests.submittedAt,
      firstDraftOn: requests.firstDraftOn,
      finalFilesOn: requests.finalFilesOn,
      teamPhase: teamStatuses.phase,
      teamStatusLabel: teamStatuses.statusLabel,
      teamStatusColor: teamStatuses.statusColor,
      teamDraftDue: teamStatuses.draftDue,
      teamFinalDeadline: teamStatuses.finalDeadline,
      teamItemName: teamStatuses.itemName,
    })
    .from(requests)
    .leftJoin(teamStatuses, eq(teamStatuses.requestId, requests.id))
    .where(
      opts.tab === 'all'
        ? and(filtered, sql`${tabOf} is not null`)
        : and(filtered, sql`${tabOf} = ${opts.tab}`),
    )
    .orderBy(desc(requests.updatedAt), desc(requests.id))
    .limit(SCHEDULE_LIMIT);
}

/**
 * Where a sent request lives outside Creative Hub: its project number and the links to the
 * Monday item and the Drive folder, once the jobs have made them.
 */
export async function getRequestPlaces(requestId: string, mondayAccountUrl?: string) {
  const db = getDb();
  const [ops, [project]] = await Promise.all([
    db
      .select({
        operation: operations.operation,
        externalId: operations.externalId,
        response: operations.response,
      })
      .from(operations)
      .where(and(eq(operations.requestId, requestId), eq(operations.status, 'succeeded'))),
    db
      .select({ number: projects.number })
      .from(projects)
      .where(eq(projects.requestId, requestId))
      .limit(1),
  ]);
  return { projectNumber: project?.number, ...placesFromOperations(ops, mondayAccountUrl) };
}

/** Links to a request's Monday item, Drive folder and Slack channel, from its finished steps. */
export function placesFromOperations(
  ops: {
    operation: string;
    externalId: string | null;
    response: Record<string, unknown> | null;
  }[],
  mondayAccountUrl?: string,
) {
  const op = (name: string) => ops.find((o) => o.operation === name && o.externalId);
  const monday = op('monday.item');
  const drive = op('drive.folder');
  const boardId = monday?.response?.boardId;
  const base = mondayAccountUrl?.replace(/\/+$/, '');
  return {
    mondayUrl:
      monday && base && (typeof boardId === 'string' || typeof boardId === 'number')
        ? `${base}/boards/${boardId}/pulses/${monday.externalId}`
        : undefined,
    /** The item exists, even when we have no address to link it. */
    onMonday: !!monday,
    driveUrl: drive ? `https://drive.google.com/drive/folders/${drive.externalId}` : undefined,
    /** The project's Slack channel, once the Slack step exists (it stores the channel's url). */
    slackUrl: (() => {
      const url = op('slack.channel')?.response?.url;
      return typeof url === 'string' && /^https:\/\//.test(url) ? url : undefined;
    })(),
  };
}

/**
 * Where the card's Slack line leads: the last message in the request's project channel, or the
 * channel itself when there is none. Null when the request has no channel.
 */
export async function getSlackTarget(requestId: string) {
  const db = getDb();
  const [[op], [activity]] = await Promise.all([
    db
      .select({ response: operations.response })
      .from(operations)
      .where(
        and(
          eq(operations.requestId, requestId),
          eq(operations.operation, 'slack.channel'),
          eq(operations.status, 'succeeded'),
        ),
      )
      .limit(1),
    db.select().from(slackActivity).where(eq(slackActivity.requestId, requestId)).limit(1),
  ]);
  const channelUrl = op?.response?.url;
  if (typeof channelUrl !== 'string' || !/^https:\/\/[a-z0-9-]+\.slack\.com\//.test(channelUrl))
    return null;
  return {
    channelUrl,
    noticeTs: activity?.noticeTs ?? null,
    /** Everything read so far counts as seen once the person opens the channel. */
    seenUpTo: activity?.lastTs ?? activity?.noticeTs ?? null,
  };
}

/** Remembers that this person opened the channel, so the line leaves their card. */
export async function markSlackSeen(requestId: string, email: string, seenTs: string) {
  await getDb()
    .insert(slackSeen)
    .values({ requestId, email: email.toLowerCase(), seenTs })
    .onConflictDoUpdate({
      target: [slackSeen.requestId, slackSeen.email],
      set: { seenTs, seenAt: new Date() },
    });
}

/** The name of a public link, for the person who made it; null for anyone else. */
export async function ownLinkLabel(linkId: string | null, email: string) {
  if (!linkId) return null;
  const [link] = await getDb()
    .select({ label: publicLinks.label })
    .from(publicLinks)
    .where(and(eq(publicLinks.id, linkId), eq(publicLinks.createdByEmail, email)))
    .limit(1);
  return link ? (link.label ?? '') : null;
}
