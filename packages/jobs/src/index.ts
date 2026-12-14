import {
  brandCodes,
  projectBrandCode,
  buildBrief,
  F,
  formatDate,
  involvedPerson,
  openItems,
  readWorkflowPeople,
  resolveWorkType,
  pickFor,
  SLACK_CLOSINGS,
  slackChannelName,
  slackKickoffMessage,
  type SlackKickoff,
  type StartInfo,
  subitemsText,
  waitingOnInfo,
  WORKFLOW_PEOPLE_KEY,
  workflowNames,
  workflowRoles,
  type RequestFormData,
  type RequestMode,
} from '@creative-hub/core';
import { schema, type Database } from '@creative-hub/db';
import { and, eq, lte, or, sql } from 'drizzle-orm';
import {
  createSlackChannel,
  findSlackUserIds,
  inviteToSlackChannel,
  postSlackMessage,
  SlackError,
  slackWorkspaceUrl,
  uploadSlackFile,
  createMondayItem,
  createMondaySubitem,
  createMondayUpdate,
  ensureDriveFolder,
  findDriveChild,
  findMondayItemByName,
  findMondayUserIds,
  getDriveFile,
  getMondayBoard,
  listMondaySubitems,
  moveDriveFile,
  uploadDriveFile,
} from '@creative-hub/connectors';

import { briefDocHtml, GOOGLE_DOC_MIME } from './brief-doc';
import { mondayProjectPlan, processSubitems } from './monday-project';
import { missingInfoHtml, missingInfoSlack } from './missing-info';
import { notifyRequestEvent } from './notifications';

const {
  outbox,
  requests,
  briefVersions,
  brands,
  brandAliases,
  approvers,
  counters,
  projects,
  events,
  operations,
  users,
  settings,
} = schema;

/** Errors that mean the bot may not upload files (scope not granted yet), not a broken step. */
const SLACK_CANNOT_UPLOAD = [
  'missing_scope',
  'not_allowed_token_type',
  'method_not_supported_for_channel_type',
];

/**
 * The brand column, or the answer in the brief for requests sent before the column was filled.
 * Several brands go under Multi-Brand.
 */
function brandOf(request: { brandCode: string | null }, data: RequestFormData) {
  return request.brandCode || projectBrandCode(brandCodes(data.values?.brand));
}

const log = (msg: string) => console.log(`[jobs] ${msg}`);

/** Read at call time: the web app and the worker load env differently. */
function config() {
  const rootFolderId = process.env.GOOGLE_DRIVE_ROOT_FOLDER_ID;
  const mondayBoardId = process.env.MONDAY_BOARD_ID;
  return {
    rootFolderId,
    driveOn: !!(process.env.GOOGLE_SERVICE_ACCOUNT_JSON && rootFolderId),
    mondayBoardId,
    mondayOn: !!(process.env.MONDAY_API_TOKEN && mondayBoardId),
    /** People columns notify real people, so they stay empty unless this is turned on. */
    mondayAssignPeople: process.env.MONDAY_ASSIGN_PEOPLE === 'true',
    /**
     * A complex request gets extra tasks (budget, vendor and retailer specs, legal, stakeholder
     * approval). Off until the creative team confirms the list; simple requests never change.
     */
    tailoredPlan: process.env.TAILORED_PLAN === 'true',
    slackOn: !!process.env.SLACK_BOT_TOKEN,
    /** Private channels unless set to "false". */
    slackPrivate: process.env.SLACK_CHANNEL_PRIVATE !== 'false',
    /** Added to every project channel, e.g. Ana and Nabor. */
    slackMembers: (process.env.SLACK_DEFAULT_MEMBERS ?? '')
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
    /** Mentioned in the kickoff message: the people who pick new work up. */
    slackMentions: (process.env.SLACK_KICKOFF_MENTIONS ?? '')
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
    /** GIFs for the kickoff message, one picked per request; empty means none. */
    slackGifs: (process.env.SLACK_KICKOFF_GIFS ?? '')
      .split(',')
      .map((u) => u.trim())
      .filter((u) => /^https:\/\//.test(u)),
    mondayAccountUrl: (process.env.MONDAY_ACCOUNT_URL ?? '').replace(/\/$/, ''),
    appUrl: (process.env.APP_URL || process.env.BETTER_AUTH_URL || '').replace(/\/$/, ''),
  };
}

/** Which integrations run when a request is sent, for "What happens next". */
export function integrationsOn() {
  const c = config();
  return { drive: c.driveOn, monday: c.mondayOn, slack: c.slackOn };
}

/** Which integrations are on, for a startup line. */
export function jobsConfigSummary() {
  const c = config();
  return `Drive ${c.driveOn ? 'on' : 'off'}, Monday ${c.mondayOn ? `on, board ${c.mondayBoardId}` : 'off'}, Slack ${c.slackOn ? 'on' : 'off'}`;
}

function text(value: unknown) {
  return typeof value === 'string' ? value : '';
}

function ascii(value: string) {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7e]/g, '?');
}

function pdfEscape(value: string) {
  return ascii(value).replaceAll('\\', '\\\\').replaceAll('(', '\\(').replaceAll(')', '\\)');
}

/** Small dependency-free PDF writer for the project's text brief. */
function makePdf(
  title: string,
  sections: { title: string; rows: { label: string; value: string }[] }[],
) {
  const lines = [
    title,
    ...sections.flatMap((section) => [
      section.title,
      ...section.rows.flatMap((row) => {
        const raw = `${row.label}: ${row.value || '—'}`;
        const chunks: string[] = [];
        for (let i = 0; i < raw.length; i += 92) chunks.push(raw.slice(i, i + 92));
        return chunks.length ? chunks : [''];
      }),
      '',
    ]),
  ];
  const pageLines: string[][] = [];
  for (let i = 0; i < lines.length; i += 48) pageLines.push(lines.slice(i, i + 48));
  if (pageLines.length === 0) pageLines.push([]);
  const objects: string[] = [];
  const add = (value: string) => (objects.push(value), objects.length);
  const catalogId = add('');
  const pagesId = add('');
  const fontId = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  const pageIds: number[] = [];
  for (const page of pageLines) {
    const stream = `BT\n/F1 10 Tf\n48 750 Td\n14 TL\n${page.map((line, i) => `${i ? 'T*\n' : ''}(${pdfEscape(line)}) Tj`).join('\n')}\nET`;
    const streamId = add(
      `<< /Length ${Buffer.byteLength(stream, 'ascii')} >>\nstream\n${stream}\nendstream`,
    );
    pageIds.push(
      add(
        `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${fontId} 0 R >> >> /Contents ${streamId} 0 R >>`,
      ),
    );
  }
  objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objects[pagesId - 1] =
    `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;
  let output = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((obj, i) => {
    offsets.push(Buffer.byteLength(output, 'ascii'));
    output += `${i + 1} 0 obj\n${obj}\nendobj\n`;
  });
  const xref = Buffer.byteLength(output, 'ascii');
  output += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1)) output += `${String(offset).padStart(10, '0')} 00000 n \n`;
  output += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(output, 'ascii');
}

/**
 * Project creation jobs from the outbox: number, Drive folder, Monday item. Each step is recorded
 * in `operations`, so a retry only redoes what failed. Used by the worker (local) and by the web
 * app on Vercel (right after Send, and from /api/jobs/run for retries).
 */
export function createJobRunner(db: Database) {
  async function reserveProject(request: typeof requests.$inferSelect, briefData: RequestFormData) {
    const existing = await db
      .select()
      .from(projects)
      .where(eq(projects.requestId, request.id))
      .limit(1);
    if (existing[0]) return existing[0];
    const brandCode = brandOf(request, briefData);
    if (!brandCode) throw new Error('Request has no selected brand');
    const brand = await db.select().from(brands).where(eq(brands.code, brandCode)).limit(1);
    if (!brand[0]) throw new Error(`Unknown brand ${brandCode}`);
    const title = text(briefData.values.title) || `Request ${request.id.slice(0, 8)}`;
    const result = await db.transaction(async (tx) => {
      const [counter] = await tx
        .insert(counters)
        .values({
          brandCode,
          prefix: `${brandCode}.`,
          lastValue: 1,
        })
        .onConflictDoUpdate({
          target: counters.brandCode,
          set: {
            prefix: `${brandCode}.`,
            lastValue: sql`${counters.lastValue} + 1`,
            updatedAt: new Date(),
          },
        })
        .returning({ lastValue: counters.lastValue });
      const sequence = counter!.lastValue;
      const number = `${brandCode}.${String(sequence).padStart(2, '0')}`;
      const type = resolveWorkType(request.workType, briefData);
      if (!type) throw new Error('Unknown work type on request');
      const [project] = await tx
        .insert(projects)
        .values({
          requestId: request.id,
          brandCode,
          sequence,
          number,
          name: title,
          workType: request.workType,
          ownerEmail: request.requesterEmail,
          startOn: request.firstDraftOn,
          dueOn: request.finalFilesOn,
        })
        .returning();
      return project!;
    });
    return result;
  }

  /** Finance, legal and the packaging contact, as the admins keep them on the Approvers page. */
  async function workflowPeople() {
    const [row] = await db
      .select({ value: settings.value })
      .from(settings)
      .where(eq(settings.key, WORKFLOW_PEOPLE_KEY))
      .limit(1);
    return readWorkflowPeople(row?.value);
  }

  /** What the request was sent without, when the team is still waiting on it. */
  const startInfoOf = (request: typeof requests.$inferSelect) =>
    (request.startInfo ?? null) as StartInfo | null;

  /** The brief as sections (for the PDF, the Google Doc and Slack), with its type and brand. */
  async function briefOf(request: typeof requests.$inferSelect, briefData: RequestFormData) {
    const type = resolveWorkType(request.workType, briefData);
    if (!type) throw new Error('Unknown work type on request');
    const [brand] = await db
      .select()
      .from(brands)
      .where(eq(brands.code, brandOf(request, briefData)!))
      .limit(1);
    if (!brand) throw new Error(`Unknown brand ${request.brandCode}`);
    const aliases = await db
      .select()
      .from(brandAliases)
      .where(eq(brandAliases.brandCode, brand.code));
    const brandList = [
      {
        code: brand.code,
        short: brand.short ?? undefined,
        name: brand.name,
        aliases: aliases.map((a) => a.alias),
      },
    ];
    const people = (await db.select().from(approvers).where(eq(approvers.active, true))).map(
      (person) => ({
        email: person.email,
        name: person.name,
        title: person.title ?? undefined,
        active: person.active,
      }),
    );
    const brief = buildBrief(
      type,
      request.mode as RequestMode,
      briefData,
      request.requesterEmail,
      brandList,
      people,
    );
    return { type, brand, brief, people };
  }

  function briefPdf(
    project: typeof projects.$inferSelect,
    brief: { title: string; rows: { label: string; value: string }[] }[],
  ) {
    return makePdf(
      `${project.number} — ${project.name}`,
      brief.map((s) => ({ title: s.title, rows: s.rows })),
    );
  }

  async function createProjectDrive(
    request: typeof requests.$inferSelect,
    briefData: RequestFormData,
  ) {
    const { rootFolderId: ROOT_FOLDER_ID } = config();
    if (!ROOT_FOLDER_ID) throw new Error('GOOGLE_DRIVE_ROOT_FOLDER_ID is not configured');
    const { type, brand, brief } = await briefOf(request, briefData);
    if (!brand.driveFolderId)
      throw new Error(`Brand ${request.brandCode} has no Google Drive folder ID`);
    const project = await reserveProject(request, briefData);
    const projectFolder = await ensureDriveFolder(project.number, brand.driveFolderId);
    const assetsFolder = await ensureDriveFolder('Briefing and Assets', projectFolder.id);
    const briefName = `${project.number} - Brief.pdf`;
    if (!(await findDriveChild(projectFolder.id, briefName))) {
      const bytes = briefPdf(project, brief);
      await uploadDriveFile({
        name: briefName,
        mimeType: 'application/pdf',
        parentId: projectFolder.id,
        bytes,
      });
    }
    // The same brief as an editable Google Doc, next to the files it describes.
    const docName = `${project.number} - Brief`;
    if (!(await findDriveChild(assetsFolder.id, docName))) {
      await uploadDriveFile({
        name: docName,
        mimeType: 'text/html',
        convertTo: GOOGLE_DOC_MIME,
        parentId: assetsFolder.id,
        bytes: Buffer.from(
          briefDocHtml({
            project,
            brief,
            subtasks: processSubitems(type, briefData, project.name, {
              tailored: config().tailoredPlan,
              people: workflowNames(await workflowPeople()),
            }),
            subtasksNote: subitemsText(type, briefData),
          }),
          'utf8',
        ),
      });
    }
    const uploads = Array.isArray(briefData.uploads) ? briefData.uploads : [];
    for (const upload of uploads) {
      if (!upload || typeof upload !== 'object' || !('id' in upload) || !('name' in upload))
        continue;
      // Files are staged in a request folder under the test root and moved here after submission.
      if (
        !('parentId' in upload) ||
        typeof upload.id !== 'string' ||
        typeof upload.name !== 'string'
      )
        continue;
      const file = await getDriveFile(upload.id);
      if (!file.parents?.includes(assetsFolder.id)) await moveDriveFile(upload.id, assetsFolder.id);
    }
    return { project, projectFolder, assetsFolder };
  }

  /** The id of the brief's Google Doc in the project folder, when Drive made one. */
  async function briefDocIn(projectFolderId: string, project: typeof projects.$inferSelect) {
    const assets = await findDriveChild(projectFolderId, 'Briefing and Assets');
    if (!assets) return undefined;
    return (await findDriveChild(assets.id, `${project.number} - Brief`))?.id;
  }

  /**
   * The project's Slack channel, in recorded steps so a retry never makes a second channel or
   * message: create it, invite the people, post the kickoff message, add the brief PDF.
   * Never deletes.
   */
  async function createSlackChannelFor(
    request: typeof requests.$inferSelect,
    data: RequestFormData,
    project: typeof projects.$inferSelect,
    links: { driveFolderId?: string; mondayItemId?: string },
  ) {
    const c = config();
    const type = resolveWorkType(request.workType, data);
    const [brand] = await db
      .select()
      .from(brands)
      .where(eq(brands.code, project.brandCode))
      .limit(1);
    const channelId = await runStep(request.id, 'slack.channel', async () => {
      const channel = await createSlackChannel(
        slackChannelName(project.number, brand?.short ?? null, project.name),
        c.slackPrivate,
      );
      const url = `${await slackWorkspaceUrl()}archives/${channel.id}`;
      return { externalId: channel.id, response: { url, name: channel.name } };
    });
    await runStep(request.id, 'slack.invite', async () => {
      // The default people, and whoever asked: they are sent to this channel from their card
      // ("Florence wrote on Slack"), so they must be able to open it.
      // With the tailored plan, finance and legal join the channels of the projects that
      // need them.
      const brought = c.tailoredPlan && type ? await workflowPeople() : null;
      const emails = [
        ...c.slackMembers,
        request.requesterEmail,
        data.contact?.email,
        involvedPerson(data.values[F.contact])?.email,
        ...(brought && type ? workflowRoles(type, data).map((role) => brought[role]?.email) : []),
      ]
        .filter((e): e is string => !!e && e.includes('@'))
        .map((e) => e.trim().toLowerCase());
      const ids = await findSlackUserIds([...new Set(emails)]);
      await inviteToSlackChannel(channelId, [...ids.values()]);
      return { externalId: channelId, response: { invited: [...ids.keys()] } };
    });
    await runStep(request.id, 'slack.post', async () => {
      const { people } = await briefOf(request, data);
      const list: SlackKickoff['links'] = [];
      if (links.mondayItemId && c.mondayAccountUrl && c.mondayBoardId)
        list.push({
          emoji: 'clipboard',
          label: 'Monday',
          text: 'Open the item',
          url: `${c.mondayAccountUrl}/boards/${c.mondayBoardId}/pulses/${links.mondayItemId}`,
        });
      if (links.driveFolderId)
        list.push({
          emoji: 'open_file_folder',
          label: 'Drive',
          text: 'Project folder',
          url: `https://drive.google.com/drive/folders/${links.driveFolderId}`,
        });
      const doc = links.driveFolderId ? await briefDocIn(links.driveFolderId, project) : undefined;
      if (doc)
        list.push({
          emoji: 'memo',
          label: 'Brief',
          text: 'Google Doc',
          url: `https://docs.google.com/document/d/${doc}/edit`,
        });
      if (c.appUrl)
        list.push({
          emoji: 'link',
          label: 'Creative Hub',
          text: 'Request and conversation',
          url: `${c.appUrl}/requests/${request.id}`,
        });
      const date = (v: string | null) => (v ? formatDate(v) : null);
      const [requesterUser] = await db
        .select({ name: users.name })
        .from(users)
        .where(eq(users.email, request.requesterEmail))
        .limit(1);
      const involved = involvedPerson(data.values[F.contact], people);
      const mention = c.slackMentions.length
        ? [...(await findSlackUserIds(c.slackMentions)).values()]
        : [];
      const message = slackKickoffMessage({
        projectLine: `${project.number} – ${brand?.short ?? brand?.name ?? project.brandCode} – ${project.name}`,
        typeName: type?.name ?? request.workType,
        brand: brand?.name ?? null,
        priority: text(data.values[F.priority]) || null,
        requester: {
          name: data.contact?.name ?? requesterUser?.name ?? null,
          email: data.contact?.email ?? request.requesterEmail,
        },
        involved,
        firstDraft: date(request.firstDraftOn),
        finalFiles: date(request.finalFilesOn),
        objective: text(data.values[F.objective]) || null,
        keyMessage: text(data.values[F.message]) || null,
        summary: data.assist?.summary ?? null,
        links: list,
        mention,
        gifUrl: c.slackGifs.length ? pickFor(request.id, c.slackGifs) : null,
        closing: pickFor(request.id, SLACK_CLOSINGS) ?? null,
      });
      const ts = await postSlackMessage(channelId, message.text, message.blocks);
      return { externalId: ts };
    });
    // The brief as a PDF right under the message (in the channel, not in a thread), so it can be
    // read without opening anything. Without the `files:write` scope this step fails on its own
    // and the project is still complete.
    await runStep(request.id, 'slack.brief_pdf', async () => {
      const { brief } = await briefOf(request, data);
      const fileId = await uploadSlackFile({
        channelId,
        filename: `${project.number} - Brief.pdf`,
        title: `${project.number} – Brief`,
        bytes: briefPdf(project, brief),
        comment: 'The brief as a PDF',
      });
      return { externalId: fileId };
    }).catch((error) => {
      if (error instanceof SlackError && SLACK_CANNOT_UPLOAD.includes(error.code)) {
        log(`brief PDF not posted to Slack for ${project.number}: ${error.code}`);
        return '';
      }
      throw error;
    });
    // Sent with details missing: the channel hears what the team is waiting on.
    const info = startInfoOf(request);
    if (waitingOnInfo(info))
      await runStep(request.id, 'slack.missing_info', async () => ({
        externalId: await postSlackMessage(channelId, missingInfoSlack(openItems(info))),
      }));
    return channelId;
  }

  /**
   * One step of creating a project (Drive folder, Monday item…), recorded in `operations` so a
   * retried job skips what already succeeded. Returns the external id.
   */
  async function runStep(
    requestId: string,
    operation: string,
    fn: () => Promise<{ externalId: string; response?: Record<string, unknown> }>,
  ): Promise<string> {
    const [done] = await db
      .select()
      .from(operations)
      .where(and(eq(operations.requestId, requestId), eq(operations.operation, operation)))
      .limit(1);
    if (done?.status === 'succeeded' && done.externalId) return done.externalId;
    await db
      .insert(operations)
      .values({ requestId, operation, status: 'started', attempts: 1 })
      .onConflictDoUpdate({
        target: [operations.requestId, operations.operation],
        set: {
          status: 'started',
          attempts: sql`${operations.attempts} + 1`,
          updatedAt: new Date(),
        },
      });
    try {
      const { externalId, response } = await fn();
      await db
        .update(operations)
        .set({
          status: 'succeeded',
          externalId,
          response: response ?? null,
          error: null,
          completedAt: new Date(),
        })
        .where(and(eq(operations.requestId, requestId), eq(operations.operation, operation)));
      return externalId;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await db
        .update(operations)
        .set({ status: 'failed', error: message.slice(0, 2000) })
        .where(and(eq(operations.requestId, requestId), eq(operations.operation, operation)));
      throw error;
    }
  }

  /** The project item on the Master Board with its process subitems. Creates only, never deletes. */
  async function createMondayProject(
    request: typeof requests.$inferSelect,
    data: RequestFormData,
    project: typeof projects.$inferSelect,
    driveFolderId: string | undefined,
  ) {
    const type = resolveWorkType(request.workType, data);
    if (!type) throw new Error('Unknown work type on request');
    const [brand] = await db
      .select()
      .from(brands)
      .where(eq(brands.code, project.brandCode))
      .limit(1);
    if (!brand) throw new Error(`Unknown brand ${project.brandCode}`);
    const {
      mondayBoardId: MONDAY_BOARD_ID,
      mondayAssignPeople: MONDAY_ASSIGN_PEOPLE,
      tailoredPlan: TAILORED_PLAN,
      appUrl: APP_URL,
    } = config();
    const plan = mondayProjectPlan({
      type,
      data,
      project,
      brand,
      briefUrl: `${APP_URL}/requests/${request.id}`,
      tailored: TAILORED_PLAN,
      people: TAILORED_PLAN ? workflowNames(await workflowPeople()) : undefined,
      missingInfo: waitingOnInfo(startInfoOf(request)),
      driveUrl: driveFolderId
        ? `https://drive.google.com/drive/folders/${driveFolderId}`
        : undefined,
    });
    const board = await getMondayBoard(MONDAY_BOARD_ID!);
    const group = board.groups.find((g) => g.title === plan.group);
    const columnId = new Map(board.columns.map((c) => [c.title, c.id]));
    const values: Record<string, unknown> = {};
    for (const [title, value] of Object.entries(plan.values)) {
      const id = columnId.get(title);
      if (id) values[id] = value;
    }
    if (MONDAY_ASSIGN_PEOPLE) {
      // Approver, owners and responsible people; anyone Monday does not know is left out.
      const userIds = await findMondayUserIds([...new Set(Object.values(plan.people).flat())]);
      for (const [title, emails] of Object.entries(plan.people)) {
        const ids = emails.flatMap((e) => userIds.get(e.toLowerCase()) ?? []);
        const column = columnId.get(title);
        if (column && ids.length)
          values[column] = { personsAndTeams: ids.map((id) => ({ id, kind: 'person' })) };
      }
    }
    const itemId =
      (await findMondayItemByName(board.id, plan.name))?.id ??
      (await createMondayItem({
        boardId: board.id,
        groupId: group?.id,
        name: plan.name,
        columnValues: values,
      }));
    const existing = new Set((await listMondaySubitems(itemId)).map((s) => s.name));
    for (const name of plan.subitems)
      if (!existing.has(name)) await createMondaySubitem(itemId, name);
    return { externalId: itemId, response: { boardId: board.id, name: plan.name } };
  }

  async function processJob(): Promise<boolean> {
    const { driveOn: DRIVE_ON, mondayOn: MONDAY_ON, slackOn: SLACK_ON } = config();
    const job = await db.transaction(async (tx) => {
      const [row] = await tx
        .select()
        .from(outbox)
        .where(
          and(
            or(eq(outbox.status, 'pending'), eq(outbox.status, 'processing')),
            lte(outbox.nextAttemptAt, new Date()),
          ),
        )
        .orderBy(outbox.createdAt)
        .limit(1)
        .for('update', { skipLocked: true });
      if (!row) return undefined;
      await tx
        .update(outbox)
        .set({
          status: 'processing',
          attempts: row.attempts + 1,
          nextAttemptAt: new Date(Date.now() + 10 * 60_000),
        })
        .where(eq(outbox.id, row.id));
      return row;
    });
    if (!job) return false;
    try {
      if (job.kind !== 'project.create' || !job.requestId)
        throw new Error(`Unsupported outbox job: ${job.kind}`);
      const [request] = await db
        .select()
        .from(requests)
        .where(eq(requests.id, job.requestId))
        .limit(1);
      const [version] = await db
        .select()
        .from(briefVersions)
        .where(and(eq(briefVersions.requestId, job.requestId), eq(briefVersions.version, 1)))
        .limit(1);
      if (!request || !version) throw new Error('Request or submitted brief was not found');
      const data = version.data as unknown as RequestFormData;
      const project = await reserveProject(request, data);
      // Each step runs on its own: Monday still gets its item while Drive waits for access.
      const failures: string[] = [];
      let driveFolderId: string | undefined;
      if (DRIVE_ON) {
        try {
          driveFolderId = await runStep(request.id, 'drive.folder', async () => {
            const { projectFolder } = await createProjectDrive(request, data);
            return { externalId: projectFolder.id };
          });
        } catch (error) {
          failures.push(`Drive: ${error instanceof Error ? error.message : String(error)}`);
        }
      }
      let mondayItemId: string | undefined;
      if (MONDAY_ON) {
        try {
          mondayItemId = await runStep(request.id, 'monday.item', () =>
            createMondayProject(request, data, project, driveFolderId),
          );
          // Sent with details missing: the item says what the team is waiting on.
          const info = startInfoOf(request);
          const itemId = mondayItemId;
          if (waitingOnInfo(info))
            await runStep(request.id, 'monday.missing_info', async () => ({
              externalId: await createMondayUpdate(itemId, missingInfoHtml(openItems(info))),
            }));
        } catch (error) {
          failures.push(`Monday: ${error instanceof Error ? error.message : String(error)}`);
        }
      }
      // Only when the requester ticked it on "Check and send" (requests sent before the choice
      // existed have no answer and keep getting one).
      if (SLACK_ON && data.slackChannel !== false) {
        try {
          await createSlackChannelFor(request, data, project, { driveFolderId, mondayItemId });
        } catch (error) {
          failures.push(`Slack: ${error instanceof Error ? error.message : String(error)}`);
        }
      }
      if (failures.length) throw new Error(failures.join(' | '));
      await db.transaction(async (tx) => {
        await tx
          .update(outbox)
          .set({ status: 'done', processedAt: new Date(), lastError: null })
          .where(eq(outbox.id, job.id));
        await tx.insert(events).values({
          requestId: request.id,
          projectId: project.id,
          type: 'project.created',
          toStatus: 'submitted',
          briefVersion: 1,
          data: {
            projectNumber: project.number,
            ...(driveFolderId && { driveFolderId }),
            ...(mondayItemId && { mondayItemId }),
          },
        });
        await notifyRequestEvent(tx, request.id, {
          kind: 'project.created',
          projectNumber: project.number,
        });
      });
      log(`created ${project.number} for request ${request.id}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const retry = job.attempts < 7;
      await db
        .update(outbox)
        .set({
          status: retry ? 'pending' : 'failed',
          lastError: message.slice(0, 2000),
          // 1, 2, 4… minutes, at most 30: a retry run never hits the same failure twice.
          nextAttemptAt: new Date(Date.now() + Math.min(30, 2 ** (job.attempts - 1)) * 60_000),
        })
        .where(eq(outbox.id, job.id));
      await db.insert(events).values({
        requestId: job.requestId,
        type: 'operation.failed',
        error: message.slice(0, 2000),
        data: { job: job.kind, retry },
      });
      // Out of retries: the admins hear, so a request never sits failed unseen. A failed write
      // here must not stop the worker.
      if (!retry && job.requestId) {
        try {
          await notifyRequestEvent(db, job.requestId, { kind: 'project.failed', jobId: job.id });
        } catch (notifyError) {
          log(`notification for failed job ${job.id} failed: ${String(notifyError)}`);
        }
      }
      log(`job ${job.id} failed${retry ? ' (retry queued)' : ''}: ${message}`);
    }
    return true;
  }

  /** Runs due jobs one by one until none are left, `max` are done or time runs out. */
  async function processDueJobs(opts: { max?: number; budgetMs?: number } = {}) {
    const { max = 20, budgetMs = 50_000 } = opts;
    const until = Date.now() + budgetMs;
    let processed = 0;
    while (processed < max && Date.now() < until && (await processJob())) processed++;
    return processed;
  }

  return { processJob, processDueJobs };
}
export { commentSummarizer, refreshTeamStatuses, summarizeTeamComments } from './team-status-sync';
export { refreshSlackActivity, summarizeSlackNotices } from './slack-activity-sync';
export {
  extractPastWorkFacts,
  PAST_WORK_STALE_MS,
  pastWorkSyncedAt,
  syncPastWork,
} from './past-work-sync';
export { SKU_STALE_MS, skusSyncedAt, syncSkus } from './sku-sync';
export { syncSlackDigests } from './slack-digest-sync';
export {
  adminEmails,
  kindsTurnedOff,
  NOTIFICATION_SETTINGS_KEY,
  notificationSettings,
  notifyRequestEvent,
  requestAudience,
  writeNotifications,
  type DbOrTx,
  type NotificationSettings,
} from './notifications';
export { activeTeamRequestIds, FOLLOW_CLOSED_MS } from './team-status-sync';
export { syncWorkAssignments } from './work-assignment-sync';
export { syncBoard } from './work-assignment-sync';
export { mondayDatesDecided, mondayInfoArrived } from './start-info-sync';
export { COL as MONDAY_COL, STATUS_MISSING_INFO } from './monday-project';
