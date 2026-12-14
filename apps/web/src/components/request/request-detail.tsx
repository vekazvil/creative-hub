import {
  buildBrief,
  F,
  formatDate,
  formatTracked,
  PM_SKILLS,
  todayInTexas,
  waitingOnInfo,
  type FieldValue,
  type UploadedFileRef,
} from '@creative-hub/core';
import { integrationsOn } from '@creative-hub/jobs';
import {
  ArrowLeft,
  CheckCircle2,
  CircleAlert,
  Clock,
  MessagesSquare,
  Plus,
  Sparkles,
} from 'lucide-react';
import Link from 'next/link';

import { RequestPlaces } from '@/components/request/request-places';
import { StartInfoPanel } from '@/components/request/start-info-panel';
import { StatusBadge } from '@/components/request/status-badge';
import { StatusChat, type AskResult } from '@/components/request/status-chat';
import { Button } from '@/components/ui/button';
import { latestApproval } from '@/lib/approvals';
import { getApprovers } from '@/lib/approvers';
import { getBrands } from '@/lib/brands';
import { env } from '@/lib/env';
import { freshTeamStatus } from '@/lib/jobs';
import { getRequestPlaces, ownLinkLabel, type withType } from '@/lib/requests/data';
import { reporterOfLink } from '@/lib/public-links';
import {
  APP_FILES,
  getTrackedRequest,
  listRequestMessages,
  type FileBase,
} from '@/lib/requests/status';
import { getSkuProducts } from '@/lib/skus';
import { canDecideDates, openStartFields, ownsRequest, startInfoOf } from '@/lib/start-info';
import { cn } from '@/lib/utils';

/**
 * A sent request: what it is, where it stands, where it is kept, the brief as sent and its own
 * chat. Used for signed-in people (/requests/<id>) and for guests on the status page
 * (/track/<id>). The caller has checked that `viewerEmail` may see it.
 */
export async function RequestDetail({
  request,
  type,
  mode,
  data,
  viewerEmail,
  ask,
  back,
  startHref,
  fileBase = APP_FILES,
  projectChatHref,
  startInfo: startActions,
}: ReturnType<typeof withType> & {
  viewerEmail: string;
  /** Server action answering a question in this request's chat. */
  ask: (question: string) => Promise<AskResult>;
  back: { href: string; label: string };
  /** "Start another request", when the viewer can start one from here. */
  startHref?: string;
  /** Where the chat's file links point (guests only get files under /track). */
  fileBase?: FileBase;
  /** The project's chat in the Chat tab, for a signed-in person who may see it. */
  projectChatHref?: string;
  /**
   * For a signed-in person: how missing details are added and the suggested dates decided.
   * Without it the checklist is shown read-only (the status page for guests).
   */
  startInfo?: {
    viewerName: string;
    fill: (input: {
      answers: Record<string, FieldValue>;
      uploads: UploadedFileRef[];
    }) => Promise<{ ok: true } | { ok: false; error: string }>;
    decide: (accept: boolean) => Promise<{ ok: true } | { ok: false; error: string }>;
  };
}) {
  const id = request.id;
  const waiting = request.status === 'pending_approval';
  const rejected = request.status === 'rejected';
  const decision = rejected || request.status === 'approved' ? await latestApproval(id) : null;
  // What the team's Monday item says now, before it is shown.
  await freshTeamStatus([id]);
  const [places, team, brands, approvers, linkLabel, reporter] = await Promise.all([
    getRequestPlaces(id, env().MONDAY_ACCOUNT_URL || undefined),
    getTrackedRequest(id),
    getBrands(),
    getApprovers(),
    ownLinkLabel(request.publicLinkId, viewerEmail),
    reporterOfLink(request.publicLinkId),
  ]);
  // Through a public link: who filled the form in, and (for the link's owner) which link.
  const sender = request.publicLinkId && data.contact?.email ? data.contact : null;
  // This request's own chat; the person's other requests each have theirs.
  const messages = await listRequestMessages(viewerEmail, id, places.driveUrl, fileBase);
  const title = request.title ?? 'Untitled';
  const brief = buildBrief(type, mode, data, request.requesterEmail, brands, approvers);
  const answer = (fieldId: string) =>
    brief.flatMap((s) => s.rows).find((row) => row.id === fieldId)?.value || null;
  // People as names at a glance; each shows its email when pointed at.
  const peopleOf = (fieldId: string) =>
    [...(answer(fieldId) ?? '').matchAll(/([^,()]+?)\s*\(([^()\s]+@[^()\s]+)\)/g)].map((m) => ({
      name: m[1]!.trim(),
      email: m[2]!,
    }));
  const pmAnswers = data.pm?.answered ?? [];
  // Sent with details still missing: the checklist, and who may fill it in or decide on dates.
  const info = startInfoOf(request);
  const waitingInfo = waitingOnInfo(info);
  const canFill = !!startActions && waitingInfo && ownsRequest(request, viewerEmail);
  const [canDecide, skus] = info
    ? await Promise.all([
        startActions ? canDecideDates(data, viewerEmail) : false,
        canFill ? getSkuProducts() : [],
      ])
    : [false, []];
  const openFields = canFill
    ? openStartFields({ request, type, mode, data }).map((o) => ({
        id: o.item.id,
        label: o.item.label,
        field: o.field,
        value: o.value,
      }))
    : [];
  const today = todayInTexas();
  const facts: {
    label: string;
    value?: string | null;
    late?: boolean;
    people?: { name: string; email: string }[];
  }[] = [
    {
      label: 'First draft',
      value: request.firstDraftOn && formatDate(request.firstDraftOn),
      late: !!request.firstDraftOn && request.firstDraftOn < today,
    },
    {
      label: 'Final files',
      value: request.finalFilesOn && formatDate(request.finalFilesOn),
      late: !!request.finalFilesOn && request.finalFilesOn < today,
    },
    { label: 'Priority', value: answer(F.priority) },
    { label: 'Brand', value: answer(F.brand) },
    { label: 'Approver', value: answer(F.approver), people: peopleOf(F.approver) },
    { label: 'Owner', value: answer(F.owner), people: peopleOf(F.owner) },
    { label: 'Responsible', value: answer(F.responsible), people: peopleOf(F.responsible) },
    {
      label: 'Reporter',
      value:
        reporter &&
        `${reporter.name} (${reporter.email})${reporter.company ? ` · ${reporter.company}` : ''}`,
      people: reporter ? [{ name: reporter.name, email: reporter.email }] : undefined,
    },
    {
      label: 'Sent by',
      value: sender && (sender.name ? `${sender.name} (${sender.email})` : sender.email),
      people: sender?.name ? [{ name: sender.name, email: sender.email }] : undefined,
    },
    {
      label: 'Via public link',
      value: linkLabel === null ? null : linkLabel || 'Yes',
    },
    { label: 'Person involved', value: answer(F.contact), people: peopleOf(F.contact) },
    { label: 'Retailer or vendor contact', value: answer(F.outsideContacts) },
    { label: 'Sent', value: request.submittedAt && formatDate(day(request.submittedAt)) },
    {
      label: 'Time tracked',
      value:
        team?.timeTracked &&
        `${formatTracked(team.timeTracked.seconds)}${team.timeTracked.running ? ' · timer running' : ''}`,
    },
  ];
  const note = waiting
    ? 'The deadline is under 5 working days, so the PM or creative manager approves it before the creative team starts.'
    : rejected
      ? `The PM or creative manager didn’t approve it${decision?.comment ? `: “${decision.comment}”` : '.'} Change the dates or send a new request.`
      : decision?.decision === 'approved'
        ? 'Approved by the PM or creative manager. The creative team has your brief.'
        : waitingInfo
          ? 'The creative team has your brief, but can’t start until the missing details below arrive.'
          : 'The creative team has your brief.';

  return (
    <main className="mx-auto grid max-w-6xl gap-6 px-4 pt-6 pb-16 sm:px-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
      <div className="min-w-0">
        <Link
          href={back.href}
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-4" aria-hidden />
          {back.label}
        </Link>

        <header className="mt-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
          <div className="min-w-0">
            <p className="text-[13px] font-semibold tracking-wide text-muted-foreground uppercase">
              {[places.projectNumber, type.name, mode === 'update' && 'Update']
                .filter(Boolean)
                .join(' · ')}
            </p>
            <h1 className="mt-1 text-[30px] leading-tight font-semibold sm:text-[34px]">
              {team?.renamedTo ?? title}
            </h1>
            {team?.renamedTo && (
              <p className="mt-1 text-[15px] text-muted-foreground">
                Renamed on Monday. Was “{title}”
              </p>
            )}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <StatusBadge status={request.status} />
              {team?.teamLine && (
                <span
                  className={cn(
                    'inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium',
                    team.waitingOnYou
                      ? 'bg-[#fff1df] text-[#8a4b00] dark:bg-[#3a2a12] dark:text-[#ffb35c]'
                      : 'bg-secondary text-muted-foreground',
                  )}
                >
                  {team.teamLine}
                </span>
              )}
            </div>
          </div>
          {(startHref || projectChatHref) && (
            <div className="flex flex-wrap items-center gap-2">
              {projectChatHref && (
                <Button asChild variant="secondary">
                  <Link href={projectChatHref}>
                    <MessagesSquare aria-hidden />
                    Chat about this project
                  </Link>
                </Button>
              )}
              {startHref && (
                <Button asChild variant="secondary">
                  <Link href={startHref}>
                    <Plus aria-hidden />
                    Start another request
                  </Link>
                </Button>
              )}
            </div>
          )}
        </header>

        <div className="mt-6 space-y-6">
          <section
            className={cn(
              'flex items-start gap-3 rounded-2xl px-4 py-3.5 text-[15px]',
              waiting
                ? 'bg-[#fff4e5] text-[#8a4b00] dark:bg-[#3a2a12] dark:text-[#ffb35c]'
                : rejected
                  ? 'bg-destructive/10 text-destructive'
                  : 'bg-success/10 text-success',
            )}
          >
            {waiting ? (
              <Clock className="mt-0.5 size-5 shrink-0" aria-hidden />
            ) : rejected ? (
              <CircleAlert className="mt-0.5 size-5 shrink-0" aria-hidden />
            ) : (
              <CheckCircle2 className="mt-0.5 size-5 shrink-0" aria-hidden />
            )}
            <div>
              <p className="font-semibold">
                {waiting
                  ? 'Sent, waiting for approval'
                  : rejected
                    ? 'Not approved'
                    : 'Request sent'}
              </p>
              <p className="text-foreground/80">{note}</p>
              {team?.teamSummary && (
                <p className="mt-1.5 text-foreground/80">
                  <span className="font-medium">Latest from the team:</span> {team.teamSummary}
                </p>
              )}
            </div>
          </section>

          {info && (
            <StartInfoPanel
              requestId={id}
              info={{
                items: info.items.map((i) => ({ id: i.id, label: i.label, done: !!i.doneAt })),
                complete: !!info.completeAt,
                sent: info.dates,
                suggestion: info.suggestion,
                decision: info.decision && { accepted: info.decision.accepted },
              }}
              open={openFields}
              canFill={canFill}
              canDecide={canDecide}
              requester={startActions?.viewerName ?? ''}
              brands={brands}
              approvers={approvers}
              skus={skus}
              brandValue={data.values[F.brand]}
              coBrands={data.values[F.coBrands]}
              fill={startActions?.fill}
              decide={startActions?.decide}
            />
          )}

          <section
            aria-labelledby="request-facts"
            className="rounded-3xl bg-card p-5 shadow-(--shadow-card) sm:p-6"
          >
            <h2 id="request-facts" className="text-[17px] font-semibold">
              At a glance
            </h2>
            <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-4">
              {facts
                .filter((f) => f.value)
                .map((f) => (
                  <div key={f.label} className="min-w-0">
                    <dt className="text-[12px] font-medium tracking-wide text-muted-foreground uppercase">
                      {f.label}
                    </dt>
                    <dd
                      className={cn(
                        'mt-1 text-[15px] font-medium break-words',
                        f.late && !rejected && 'text-destructive',
                      )}
                    >
                      {f.people?.length
                        ? f.people.map((person, i) => (
                            <span key={person.email}>
                              {i > 0 && ', '}
                              <span
                                tabIndex={0}
                                className="group/person relative inline-block cursor-default rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                              >
                                {person.name}
                                <span
                                  role="tooltip"
                                  className="pointer-events-none absolute bottom-full left-0 z-10 mb-1.5 rounded-lg bg-foreground px-2.5 py-1 text-xs font-normal whitespace-nowrap text-background opacity-0 shadow-(--shadow-float) transition-opacity duration-150 group-hover/person:opacity-100 group-focus-visible/person:opacity-100"
                                >
                                  {person.email}
                                </span>
                              </span>
                            </span>
                          ))
                        : f.value}
                    </dd>
                  </div>
                ))}
            </dl>
          </section>

          <section
            aria-labelledby="request-places"
            className="rounded-3xl bg-card p-5 shadow-(--shadow-card) sm:p-6"
          >
            <h2 id="request-places" className="text-[17px] font-semibold">
              Where it’s kept
            </h2>
            <div className="mt-4">
              <RequestPlaces
                places={places}
                waiting={waiting}
                integrations={integrationsOn()}
                slackWanted={data.slackChannel !== false}
                layout="tiles"
              />
            </div>
          </section>

          <section
            aria-labelledby="request-brief"
            className="rounded-3xl bg-card p-5 shadow-(--shadow-card) sm:p-6"
          >
            <h2 id="request-brief" className="text-[17px] font-semibold">
              Brief
            </h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              What you sent: the creative team works from this.
            </p>
            <div className="mt-2 divide-y divide-border">
              {brief
                .filter((s) => s.rows.some((row) => row.value))
                .map((s) => (
                  <div key={s.code} className="py-4 last:pb-0">
                    <h3 className="text-[12px] font-semibold tracking-wide text-muted-foreground uppercase">
                      {s.title}
                    </h3>
                    <dl className="mt-2 space-y-2">
                      {s.rows
                        // The PM assistant's questions get their own part below.
                        .filter((row) => row.value && !row.label.startsWith('PM · '))
                        .map((row, i) => (
                          <div
                            key={`${row.label}-${i}`}
                            className="grid gap-x-6 gap-y-0.5 text-[15px] sm:grid-cols-[200px_minmax(0,1fr)]"
                          >
                            <dt className="text-muted-foreground">{row.label}</dt>
                            <dd className="break-words whitespace-pre-wrap">{row.value}</dd>
                          </div>
                        ))}
                    </dl>
                  </div>
                ))}
            </div>

            {pmAnswers.length > 0 && (
              <div className="mt-5 border-t border-border pt-5">
                <div className="flex items-center gap-2.5">
                  <span className="flex size-8 items-center justify-center rounded-lg bg-[#f3ecfd] text-[#6b3fc9] dark:bg-[#271b40] dark:text-[#b79bf5]">
                    <Sparkles className="size-4" aria-hidden />
                  </span>
                  <div>
                    <h3 className="text-[15px] font-semibold">Questions from the PM assistant</h3>
                    <p className="text-[13px] text-muted-foreground">
                      Asked before sending, so the team has what it needs.
                    </p>
                  </div>
                </div>
                <ol className="mt-4 space-y-3">
                  {pmAnswers.map((a, i) => (
                    <li key={i} className="rounded-2xl border border-border p-4">
                      <span className="inline-flex rounded-full bg-secondary px-2 py-0.5 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                        {PM_SKILLS.find((skill) => skill.id === a.skill)?.name ?? a.skill}
                      </span>
                      <p className="mt-2.5 flex gap-2.5 text-[15px] text-muted-foreground">
                        <span className="w-5 shrink-0 font-semibold text-[#6b3fc9] dark:text-[#b79bf5]">
                          Q
                        </span>
                        <span className="break-words">{a.question}</span>
                      </p>
                      <p className="mt-1.5 flex gap-2.5 text-[15px]">
                        <span className="w-5 shrink-0 font-semibold text-foreground">A</span>
                        <span className="font-medium break-words whitespace-pre-wrap">
                          {a.answer}
                        </span>
                      </p>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Beside the whole page, as tall as the window, so it is never cut off. */}
      <StatusChat
        messages={messages.map((m) => ({
          role: m.role === 'user' ? 'user' : 'assistant',
          content: m.content,
        }))}
        ask={ask}
        title="Ask about this request"
        intro="Ask where it is, who has it, what the brief says or for its files."
        suggestions={['Where is it now?', 'When is the first draft due?', 'Which files are there?']}
        help={{
          can: [
            'Where it is now, who has it and the dates',
            'What the brief says',
            'Its files, to open or download',
            'What was said in its Slack channel and what is still open',
            'Who is in the Slack channel',
          ],
          elsewhere: 'For all your requests at once, use the chat on the overview.',
        }}
        className="lg:top-6 lg:h-[calc(100dvh-3rem)] lg:max-h-none"
      />
    </main>
  );
}

/** The Texas calendar day of a moment, as YYYY-MM-DD. */
function day(at: Date) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago' }).format(at);
}
