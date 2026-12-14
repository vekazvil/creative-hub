import {
  buildBrief,
  buildSections,
  displayValue,
  brandCodes,
  findBrand,
  formatDate,
  missingFor,
  missingRequired,
  noticeCheck,
  subitemsText,
  rewordableFields,
  uncheckedAnswers,
  type Approver,
  type Brand,
  type RequestFormData,
  type RequestMode,
  type PmReview,
  type ReviewAssist,
  type WorkType,
} from '@creative-hub/core';
import { CalendarClock, CheckCircle2, CircleAlert, Sparkles, Workflow } from 'lucide-react';
import Link from 'next/link';
import { Suspense, type ReactNode } from 'react';

import {
  AgentRead,
  AgentReadLoading,
  FilledForYou,
  PmQuestions,
  type FilledAnswer,
  type RewordableAnswer,
} from './review-assist';
import { Stepper } from './stepper';
import type { Step } from './steps';

/** "Check and send": the brief as the creative team gets it, with the send bar below. */
export function ReviewView({
  request,
  type,
  mode,
  data,
  requester,
  brands,
  approvers,
  steps,
  stepIndex,
  editHref,
  sendBar,
  assist,
  pm,
  answerPm,
  confirmFilled,
  acceptWording,
  integrations,
  startLater = false,
}: {
  request: {
    title: string | null;
    brandCode: string | null;
    firstDraftOn: string | null;
    finalFilesOn: string | null;
  };
  type: WorkType;
  mode: RequestMode;
  data: RequestFormData;
  requester: string;
  brands: Brand[];
  approvers: Approver[];
  steps: Step[];
  stepIndex: number;
  /** The details page; a section anchor is added to it. */
  editHref: string;
  /** `pmOpen` is null while the PM agent is still reading the brief. */
  sendBar: (
    missing: string[],
    urgent: boolean,
    unchecked: number,
    pmOpen: number | null,
  ) => ReactNode;
  /** The agent's read of the brief; resolves to null without AI. */
  assist: Promise<ReviewAssist | null>;
  /** The PM agent's questions; resolves to null without AI. */
  pm: Promise<PmReview | null>;
  answerPm: (answers: Record<string, string>) => Promise<void>;
  confirmFilled: (fieldIds: string[]) => Promise<void>;
  acceptWording: (fieldIds: string[]) => Promise<void>;
  /** Integrations that run when the request is sent. */
  integrations: { drive: boolean; monday: boolean; slack: boolean };
  /** Submit now, start later: only what is needed to send must be answered here. */
  startLater?: boolean;
}) {
  const brief = buildBrief(type, mode, data, requester, brands, approvers);
  const sections = buildSections(type, mode, data);
  const missing = startLater ? missingFor(sections, data, 'send') : missingRequired(sections, data);
  // What can follow after sending: the team waits on it before it starts.
  const later = startLater ? missingFor(sections, data, 'start') : [];
  const fieldsById = new Map(
    sections
      .filter((s) => s.pieceIndex === undefined)
      .flatMap((s) => s.fields.map((f) => [f.id, { field: f, sectionId: s.id }] as const)),
  );
  const filled: FilledAnswer[] = uncheckedAnswers(data).flatMap((id) => {
    const hit = fieldsById.get(id);
    const source = data.meta?.[id]?.source;
    if (!hit || (source !== 'notes' && source !== 'ai')) return [];
    const value = displayValue(hit.field, data.values[id], brands, approvers);
    return value
      ? [{ fieldId: id, label: hit.field.label, value, source, sectionId: hit.sectionId }]
      : [];
  });
  const rewordable: RewordableAnswer[] = rewordableFields(type, mode, data).map((f) => ({
    fieldId: f.id,
    label: f.label,
    current: String(data.values[f.id]),
  }));
  const notice = noticeCheck([
    request.firstDraftOn ?? undefined,
    request.finalFilesOn ?? undefined,
  ]);
  const brandNames = brandCodes(data.values.brand)
    .map((c) => findBrand(brands, c)?.name)
    .filter(Boolean)
    .join(', ');
  const unchecked = filled.length;

  return (
    <main className="mx-auto max-w-6xl px-4 pt-8 sm:px-6">
      <Stepper steps={steps} current={stepIndex} />

      <header className="mt-10">
        <div className="text-xs font-semibold tracking-wide text-muted-foreground">
          {type.code} · {mode === 'update' ? 'UPDATE' : 'NEW'}
        </div>
        <h1 className="mt-1 text-[30px] leading-tight font-semibold sm:text-[34px]">
          Check and send
        </h1>
        <p className="mt-2 text-[17px] text-muted-foreground">
          This is the brief the creative team gets, section by section.
        </p>
      </header>

      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-4">
          <Suspense fallback={<AgentReadLoading />}>
            <AgentRead assist={assist} answers={rewordable} accept={acceptWording} />
          </Suspense>
          <Suspense fallback={null}>
            <PmQuestions pm={pm} answer={answerPm} />
          </Suspense>
          <FilledForYou answers={filled} editHref={editHref} confirm={confirmFilled} />
          {brief.map((section) => (
            <section
              key={section.code}
              className="rounded-3xl bg-card p-6 shadow-(--shadow-card) sm:p-8"
            >
              <div className="flex items-center justify-between gap-4">
                <h2 className="flex items-center gap-3 text-[20px] font-semibold">
                  <span className="flex size-7 items-center justify-center rounded-full bg-secondary text-sm text-muted-foreground">
                    {section.code}
                  </span>
                  {section.title}
                </h2>
                <Link
                  href={`${editHref}#section-${section.rows.find((r) => r.sectionId)?.sectionId ?? 'basics'}`}
                  className="text-[15px] font-medium text-primary hover:underline"
                >
                  Edit
                </Link>
              </div>
              <dl className="mt-5 divide-y divide-border">
                {section.rows.map((row) => (
                  <div
                    key={row.label}
                    className="grid gap-1 py-3 sm:grid-cols-[220px_1fr] sm:gap-6"
                  >
                    <dt className="text-[15px] text-muted-foreground">{row.label}</dt>
                    <dd
                      className={`text-[15px] whitespace-pre-wrap ${row.value ? '' : 'text-destructive'}`}
                    >
                      {row.value || 'Missing'}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>

        <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
          <div className="rounded-3xl bg-card p-6 shadow-(--shadow-card)">
            <div className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              {type.name}
            </div>
            <div className="mt-1 text-[19px] leading-snug font-semibold">
              {request.title ?? 'Untitled request'}
            </div>
            {brandNames && (
              <div className="mt-1 text-[15px] text-muted-foreground">{brandNames}</div>
            )}
            <div
              className={`mt-5 flex items-center gap-2 text-[15px] ${missing.length ? 'text-destructive' : 'text-success'}`}
            >
              {missing.length ? (
                <CircleAlert className="size-4" />
              ) : (
                <CheckCircle2 className="size-4" />
              )}
              {missing.length
                ? `${missing.length} required ${missing.length === 1 ? 'question' : 'questions'} left`
                : later.length
                  ? 'Everything needed to send is answered'
                  : 'All required questions answered'}
            </div>
            {later.length > 0 && (
              <div className="mt-3 text-[15px] text-muted-foreground">
                <p>
                  {later.length === 1 ? 'One detail' : `${later.length} details`} can follow after
                  you send. The team starts once {later.length === 1 ? 'it arrives' : 'they arrive'}
                  , and the timeline counts from that day.
                </p>
                <ul className="mt-2 list-disc space-y-0.5 pl-5">
                  {later.slice(0, 8).map((m) => (
                    <li key={`${m.sectionId}:${m.fieldId}`}>
                      {m.pieceIndex === undefined ? m.label : `${m.sectionTitle}: ${m.label}`}
                    </li>
                  ))}
                  {later.length > 8 && <li>and {later.length - 8} more</li>}
                </ul>
              </div>
            )}
            {unchecked > 0 && (
              <div className="mt-3 flex items-start gap-2 text-[15px] text-[#8a4b00] dark:text-[#ffb35c]">
                <Sparkles className="mt-0.5 size-4 shrink-0" />
                <span>
                  {unchecked === 1
                    ? 'One answer was filled in for you. Confirm it before you send.'
                    : `${unchecked} answers were filled in for you. Confirm them before you send.`}
                </span>
              </div>
            )}
          </div>
          <div className="rounded-3xl bg-card p-6 shadow-(--shadow-card)">
            <div className="mb-2 flex items-center gap-2">
              <CalendarClock className="size-4 text-muted-foreground" />
              <h3 className="text-[15px] font-semibold">Timing</h3>
            </div>
            <p
              className={`text-sm ${notice?.urgent ? 'text-[#b25000] dark:text-[#ffb35c]' : 'text-muted-foreground'}`}
            >
              {notice
                ? `${notice.workingDays} working ${notice.workingDays === 1 ? 'day' : 'days'} in Texas until ${formatDate(notice.deadline)}. ${
                    notice.urgent
                      ? 'Under 5 days: the PM or creative manager approves before the creative team starts.'
                      : 'Normal notice.'
                  }`
                : 'Add the first draft and final files dates.'}
            </p>
          </div>
          <div className="rounded-3xl bg-card p-6 shadow-(--shadow-card)">
            <div className="mb-2 flex items-center gap-2">
              <Workflow className="size-4 text-muted-foreground" />
              <h3 className="text-[15px] font-semibold">What happens next</h3>
            </div>
            <ol className="list-decimal space-y-1.5 pl-5 text-sm text-muted-foreground">
              {notice?.urgent && (
                <li>
                  The PM or creative manager approves it first, because the deadline is close.
                </li>
              )}
              <li>Your request gets a project number.</li>
              {integrations.monday && (
                <li>
                  The creative team sees it on Monday, with subitems: {subitemsText(type, data)}.
                </li>
              )}
              {integrations.drive && <li>A Drive folder is made with the brief and your files.</li>}
              {integrations.slack && (
                <li>
                  A Slack channel opens for the project, with the brief and links. You are added to
                  it.
                </li>
              )}
              <li>You can follow it under My requests.</li>
            </ol>
            {!(integrations.monday && integrations.drive && integrations.slack) && (
              <p className="mt-3 text-xs text-muted-foreground">
                Not connected yet, so skipped for now:{' '}
                {[
                  !integrations.monday && 'Monday',
                  !integrations.drive && 'Drive',
                  !integrations.slack && 'Slack',
                ]
                  .filter(Boolean)
                  .join(', ')}
                .
              </p>
            )}
          </div>
        </aside>
      </div>

      <Suspense
        fallback={sendBar(
          missing.map((m) => m.label),
          notice?.urgent ?? false,
          unchecked,
          null,
        )}
      >
        <SendBarAfterPm
          pm={pm}
          render={(pmOpen) =>
            sendBar(
              missing.map((m) => m.label),
              notice?.urgent ?? false,
              unchecked,
              // With "start later" the project manager's questions can be answered after sending.
              startLater ? 0 : pmOpen,
            )
          }
        />
      </Suspense>
    </main>
  );
}

/** The send bar once the PM agent has read the brief, so its required questions count. */
async function SendBarAfterPm({
  pm,
  render,
}: {
  pm: Promise<PmReview | null>;
  render: (pmOpen: number) => ReactNode;
}) {
  const review = await pm;
  return render(review?.questions.filter((q) => q.blocking).length ?? 0);
}
