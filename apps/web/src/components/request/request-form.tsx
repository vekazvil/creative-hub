'use client';

import {
  buildSections,
  CAMPAIGN_PIECE_TYPES,
  CUSTOM_TYPE_ID,
  customWorkType,
  F,
  generatedFieldIds,
  getWorkType,
  isFilled,
  missingRequired,
  neededFor,
  noticeCheck,
  brandCodes,
  findBrand,
  MULTI_BRAND_CODE,
  requiredCount,
  sectionValue,
  subitemsText,
  suggestCoreAnswers,
  suggestDates,
  SUGGESTED_FIELDS,
  todayInTexas,
  withCoreSuggestions,
  type CoreSuggestion,
  uncheckedAnswers,
  type Approver,
  type Brand,
  type SkuProduct,
  type FieldSource,
  type FormAssistChange,
  type FieldValue,
  type FormSection,
  type RequestFormData,
  type RequestMode,
  type TypeTiming,
  type WorkType,
} from '@creative-hub/core';
import {
  AlertCircle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  Clock,
  Lightbulb,
  Plus,
  RotateCcw,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useMemo, useState, useTransition, type ReactNode } from 'react';

import { startNavigationProgress } from '@/components/app/navigation-progress';
import { saveDraft } from '@/app/(app)/requests/actions';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

import { ApproversContext, BrandsContext, FieldControl } from './field-controls';
import { FormAssistant, type FormAssistProps } from './form-assistant';
import { SkuCatalogContext } from './products-picker';
import { Stepper } from './stepper';
import { REQUEST_STEPS, type Step } from './steps';
import { useAutosave, type SaveState } from './use-autosave';

interface Props {
  /** How long the team usually takes for this type, for suggested dates; null without data. */
  timing?: TypeTiming | null;
  requestId: string;
  type: WorkType;
  mode: RequestMode;
  initial: RequestFormData;
  requester: string;
  brands: Brand[];
  approvers: Approver[];
  /** Brandfolder products for the "Products and SKUs" picker. */
  skus?: SkuProduct[];
  /** Autosave. Defaults to the signed-in requester's draft. */
  save?: (data: RequestFormData) => Promise<unknown>;
  /** Stepper and links, for flows outside "My requests" (the public link). */
  steps?: Step[];
  stepIndex?: number;
  reviewHref?: string;
  changeTypeHref?: string;
  /** Replaces the requester field's hint, e.g. on a public link where there is no account. */
  requesterHint?: string;
  /** An admin's own request: an urgent one is sent without approval. */
  skipsApproval?: boolean;
  /**
   * Submit now, start later: only what is needed to send blocks the way to "Check and send";
   * the rest can follow after sending.
   */
  startLater?: boolean;
  uploadUrl?: string;
  /** The assistant on top of the form (talk or type to fill it); absent where it can't run. */
  assist?: FormAssistProps;
}

const fieldAnchor = (sectionId: string, fieldId: string) => `f-${sectionId}-${fieldId}`;

export function RequestForm({
  timing,
  requestId,
  type,
  mode,
  initial,
  requester,
  brands,
  approvers,
  skus = [],
  save: saveProp,
  steps,
  stepIndex = 1,
  reviewHref = `/requests/${requestId}/review`,
  changeTypeHref = '/requests/new',
  skipsApproval = false,
  startLater = false,
  requesterHint,
  uploadUrl,
  assist,
}: Props) {
  const router = useRouter();
  // The agent fills the dates itself when both are still empty; the requester checks them
  // before sending, like every filled-in answer.
  const [data, setData] = useState<RequestFormData>(() => withSuggestedDates(initial, timing));
  const [showErrors, setShowErrors] = useState(false);
  const [navigating, startNav] = useTransition();
  const save = useCallback(
    (d: RequestFormData) => (saveProp ? saveProp(d) : saveDraft(requestId, d)),
    [requestId, saveProp],
  );
  const { state, flush } = useAutosave(data, save);

  // Suggested dates from how long the team usually takes for this type. A final date the
  // requester typed stays theirs; dates we filled count as ours and follow the suggestion.
  const today = todayInTexas();
  const ownFinal =
    data.meta?.[F.finalFiles]?.source === 'ai' ? undefined : (data.values[F.finalFiles] as string);
  const advice = timing ? suggestDates(timing, today, { finalFiles: ownFinal }) : null;
  const applyDates = useCallback(
    (firstDraft: string, finalFiles: string, onlyDraft = false) =>
      setData((d) => {
        const note = DATES_NOTE;
        const values: RequestFormData['values'] = { ...d.values, [F.firstDraft]: firstDraft };
        const meta: NonNullable<RequestFormData['meta']> = {
          ...d.meta,
          [F.firstDraft]: { source: 'ai', note },
        };
        if (!onlyDraft) {
          values[F.finalFiles] = finalFiles;
          meta[F.finalFiles] = { source: 'ai', note };
        }
        return { ...d, values, meta };
      }),
    [],
  );

  // A generated form follows the draft, so a removed question leaves the form right away.
  const form = data.form;
  const liveType = useMemo(
    () => (type.id === CUSTOM_TYPE_ID && form ? customWorkType(form) : type),
    [type, form],
  );
  const sections = useMemo(() => buildSections(liveType, mode, data), [liveType, mode, data]);

  // Priority, creative freedom and language are suggested, not asked: an empty answer, or one we
  // suggested, follows the suggestion as the dates and the brief change. A changed one stays.
  // Adjusted while rendering (not in an effect), so the form never shows a stale suggestion.
  const suggestions = suggestCoreAnswers(liveType, mode, data.values, today);
  const withSuggestions = withCoreSuggestions(data, liveType, mode, today);
  if (withSuggestions !== data) setData(withSuggestions);
  const generated = useMemo(() => {
    if (type.id !== CUSTOM_TYPE_ID || !form) return undefined;
    const ids = generatedFieldIds(form);
    const removed = new Set(form.removed);
    const left = ids.length - removed.size;
    return {
      ids,
      all: new Set(ids),
      // The last question stays: a generated form with none would ask nothing about the work.
      removable: left > 1 ? new Set(ids.filter((_, i) => !removed.has(i))) : new Set<string>(),
      removedCount: removed.size,
    };
  }, [type.id, form]);

  // Answers of a removed question stay in the draft, so bringing it back brings them back too.
  const removeField = (fieldId: string) =>
    setData((d) => {
      if (!d.form || !generated) return d;
      const index = generated.ids.indexOf(fieldId);
      if (index < 0) return d;
      return { ...d, form: { ...d.form, removed: [...(d.form.removed ?? []), index] } };
    });
  const restoreFields = () =>
    setData((d) => {
      if (!d.form) return d;
      const { removed: _removed, ...rest } = d.form;
      return { ...d, form: rest };
    });
  const missing = useMemo(() => missingRequired(sections, data), [sections, data]);
  // What stops the way on: everything required, or with "start later" only what is needed to send.
  const blocking = useMemo(
    () =>
      startLater
        ? missing.filter((m) => neededFor({ id: m.sectionId }, { id: m.fieldId }) === 'send')
        : missing,
    [missing, startLater],
  );
  const fromNotes = uncheckedAnswers(data).filter(
    (id) => data.meta?.[id]?.source === 'notes',
  ).length;
  const total = requiredCount(sections);
  const notice = noticeCheck([
    data.values[F.firstDraft] as string,
    data.values[F.finalFiles] as string,
  ]);

  const setValue = (section: FormSection, fieldId: string, value: FieldValue) =>
    setData((d) => {
      if (section.pieceIndex === undefined) {
        // An answer the requester changes is theirs: drop the "from the chat" / "AI suggestion" mark.
        const { [fieldId]: _dropped, ...meta } = d.meta ?? {};
        return { ...d, values: { ...d.values, [fieldId]: value }, meta };
      }
      const pieces = [...(d.pieces ?? [])];
      const piece = pieces[section.pieceIndex]!;
      pieces[section.pieceIndex] = { ...piece, values: { ...piece.values, [fieldId]: value } };
      return { ...d, pieces };
    });

  const addPiece = (pieceType: string) =>
    setData((d) => ({ ...d, pieces: [...(d.pieces ?? []), { type: pieceType, values: {} }] }));
  const removePiece = (i: number) =>
    setData((d) => ({ ...d, pieces: (d.pieces ?? []).filter((_, j) => j !== i) }));

  function goToField(sectionId: string, fieldId: string) {
    const el = document.getElementById(fieldAnchor(sectionId, fieldId));
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(
      () => el?.querySelector<HTMLElement>('input,textarea,button')?.focus({ preventScroll: true }),
      350,
    );
  }

  function continueToReview() {
    if (blocking.length > 0) {
      setShowErrors(true);
      goToField(blocking[0]!.sectionId, blocking[0]!.fieldId);
      return;
    }
    startNav(async () => {
      await flush();
      startNavigationProgress();
      router.push(reviewHref);
    });
  }

  const missingSet = new Set(blocking.map((m) => `${m.sectionId}:${m.fieldId}`));

  // What the assistant filled. A field the requester is typing in, or answered by hand while the
  // assistant was thinking, stays as it is.
  const applyAssist = (changes: Record<string, FormAssistChange>, sent: RequestFormData) =>
    setData((d) => {
      const focused = document.activeElement?.closest<HTMLElement>('[data-field]')?.dataset.field;
      const values = { ...d.values };
      const meta = { ...d.meta };
      for (const [id, change] of Object.entries(changes)) {
        if (id === focused) continue;
        const typedMeanwhile =
          JSON.stringify(d.values[id] ?? null) !== JSON.stringify(sent.values[id] ?? null) &&
          !d.meta?.[id];
        if (typedMeanwhile) continue;
        values[id] = change.value;
        meta[id] = change.meta;
      }
      return { ...d, values, meta };
    });
  const topSection = (fieldId: string) =>
    sections.find((s) => s.pieceIndex === undefined && s.fields.some((f) => f.id === fieldId));
  const labelOf = (fieldId: string) =>
    topSection(fieldId)?.fields.find((f) => f.id === fieldId)?.label;

  // The request's brand and co-brands preselect the brands in the products picker.
  const brandCode = data.values[F.brand];
  const coBrands = data.values[F.coBrands];
  const skuCatalog = useMemo(() => {
    const own = brandCodes(brandCode).flatMap((c) => {
      const b = findBrand(brands, c);
      return b ? [b.name, ...b.aliases] : [];
    });
    const co = [coBrands ?? []].flat().flatMap((v) => v.split(/[,;\n]/));
    return {
      products: skus,
      requestBrands: [...own, ...co].map((n) => n.trim()).filter(Boolean),
      everyBrand: brandCodes(brandCode).includes(MULTI_BRAND_CODE),
    };
  }, [skus, brands, brandCode, coBrands]);

  return (
    <BrandsContext value={brands}>
      <ApproversContext value={approvers}>
        <SkuCatalogContext value={skuCatalog}>
          <main className="mx-auto max-w-6xl px-4 pt-8 sm:px-6">
            <Stepper steps={steps ?? REQUEST_STEPS(requestId)} current={stepIndex} />

            <header className="mt-10 flex flex-wrap items-end justify-between gap-4">
              <div>
                <div className="text-xs font-semibold tracking-wide text-muted-foreground">
                  {type.code} · {mode === 'update' ? 'UPDATE' : 'NEW'}
                  {type.id === CUSTOM_TYPE_ID && ' · BUILT BY AI'}
                </div>
                <h1 className="mt-1 text-[30px] leading-tight font-semibold sm:text-[34px]">
                  {type.name}
                </h1>
                {type.id === CUSTOM_TYPE_ID && type.examples && (
                  <p className="mt-1 max-w-2xl text-[15px] text-muted-foreground">
                    {type.examples}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-4">
                <SaveIndicator state={state} />
                <Link
                  href={changeTypeHref}
                  className="text-[15px] font-medium text-primary hover:underline"
                >
                  {type.id === CUSTOM_TYPE_ID ? 'Start over' : 'Change type'}
                </Link>
              </div>
            </header>

            {type.process && (
              <div className="mt-6 flex gap-3 rounded-2xl bg-[#fff4e5] p-4 text-[15px] text-[#8a4b00] dark:bg-[#3a2a12] dark:text-[#ffb35c]">
                <AlertCircle className="mt-0.5 size-5 shrink-0" aria-hidden />
                {type.process}
              </div>
            )}

            <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
              <div className="space-y-6">
                {assist && (
                  <FormAssistant
                    {...assist}
                    send={async (text) => {
                      const sent = data;
                      const res = await assist.send(text, { values: sent.values, meta: sent.meta });
                      if (res.ok) applyAssist(res.changes, sent);
                      return res;
                    }}
                    labelOf={labelOf}
                    onGoTo={(fieldId) => {
                      const s = topSection(fieldId);
                      if (s) goToField(s.id, fieldId);
                    }}
                  />
                )}
                <p className="text-sm text-muted-foreground">
                  Questions marked <span className="text-destructive">*</span> are required.
                </p>
                {sections.map((section) => (
                  <SectionCard
                    key={section.id}
                    section={section}
                    data={data}
                    requester={requester}
                    requesterHint={requesterHint}
                    requestId={requestId}
                    uploadUrl={uploadUrl}
                    onUploadsChange={(uploads) => setData((d) => ({ ...d, uploads }))}
                    showErrors={showErrors}
                    missingSet={missingSet}
                    suggestions={suggestions}
                    onChange={setValue}
                    aside={
                      section.id === 'dates' && advice && timing ? (
                        <DatesAdvice
                          reason={advice.reason}
                          tight={!!advice.tight}
                          current={{
                            firstDraft: data.values[F.firstDraft] as string | undefined,
                            finalFiles: data.values[F.finalFiles] as string | undefined,
                          }}
                          suggested={advice}
                          onUse={() =>
                            applyDates(
                              advice.firstDraft,
                              advice.finalFiles,
                              ownFinal !== undefined && isFilled(ownFinal),
                            )
                          }
                        />
                      ) : undefined
                    }
                    onRemove={
                      section.pieceIndex !== undefined && (data.pieces?.length ?? 0) > 1
                        ? () => removePiece(section.pieceIndex!)
                        : undefined
                    }
                    generated={
                      generated && section.fields.some((f) => generated.all.has(f.id))
                        ? {
                            removable: generated.removable,
                            removedCount: generated.removedCount,
                            onRemove: removeField,
                            onRestore: restoreFields,
                          }
                        : undefined
                    }
                  />
                ))}
                {type.id === 'campaign' && <AddPiece onAdd={addPiece} />}
              </div>

              <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
                {data.notes && (
                  <PanelCard icon={StickyNote} title="Your notes">
                    <p className="max-h-48 overflow-auto text-sm leading-relaxed whitespace-pre-wrap text-muted-foreground">
                      {data.notes}
                    </p>
                    {fromNotes > 0 && (
                      <p className="mt-3 border-t border-border pt-3 text-sm text-foreground">
                        {fromNotes === 1
                          ? 'One answer is filled in from your notes. It’s marked in the form; check it and change it if it’s off.'
                          : `${fromNotes} answers are filled in from your notes. They’re marked in the form; check them and change anything that’s off.`}
                      </p>
                    )}
                  </PanelCard>
                )}
                <PanelCard
                  icon={missing.length === 0 ? CheckCircle2 : AlertCircle}
                  iconClass={missing.length === 0 ? 'text-success' : 'text-muted-foreground'}
                  title="Required questions"
                >
                  <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-muted">
                    <motion.div
                      className={cn(
                        'h-full rounded-full',
                        missing.length === 0 ? 'bg-success' : 'bg-primary',
                      )}
                      animate={{
                        width: `${total ? ((total - missing.length) / total) * 100 : 100}%`,
                      }}
                    />
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {missing.length === 0
                      ? `All ${total} required questions are answered.`
                      : `${total - missing.length} of ${total} answered.`}
                    {startLater && missing.length > 0 && blocking.length === 0 && (
                      <> You can send now; the team starts once the rest arrives.</>
                    )}
                  </p>
                  {missing.length > 0 && (
                    <ul className="mt-3 max-h-56 space-y-1 overflow-auto">
                      {missing.map((m) => (
                        <li key={`${m.sectionId}:${m.fieldId}`}>
                          <button
                            type="button"
                            onClick={() => goToField(m.sectionId, m.fieldId)}
                            className="w-full truncate rounded-lg px-2 py-1 text-left text-sm text-primary hover:bg-accent"
                          >
                            {m.label}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </PanelCard>
                <PanelCard icon={Clock} title="Timing">
                  {notice ? (
                    <p
                      className={cn(
                        'text-sm',
                        notice.urgent
                          ? 'text-[#b25000] dark:text-[#ffb35c]'
                          : 'text-muted-foreground',
                      )}
                    >
                      {notice.workingDays} working {notice.workingDays === 1 ? 'day' : 'days'} in
                      Texas until the first deadline.{' '}
                      {notice.urgent && skipsApproval
                        ? 'That’s under the normal 5 days. As an admin you send it without approval.'
                        : notice.urgent
                          ? 'That’s under the normal 5 days, so the PM or creative manager approves it first.'
                          : 'Normal notice, no rush approval needed.'}
                    </p>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      Normal notice is 5 working days, counted in Texas. Under that, the PM or the
                      creative manager approves first.
                    </p>
                  )}
                </PanelCard>
                <PanelCard icon={Lightbulb} title="When you send">
                  <ul className="space-y-1.5 text-sm text-muted-foreground">
                    <li>A project number and a Monday item</li>
                    <li>
                      Subitems{' '}
                      {subitemsText(liveType, data).replace(
                        'Process to be decided for website work',
                        'to be decided',
                      )}
                    </li>
                    <li>A Drive folder with the brief and your files</li>
                    <li>A Slack channel for the creative team</li>
                    <li>An email to you with the links</li>
                  </ul>
                </PanelCard>
              </aside>
            </div>

            <div className="sticky bottom-4 z-30 mt-10">
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-[28px] border border-line bg-white/95 py-2.5 pr-2.5 pl-6 shadow-(--shadow-float) backdrop-blur-xl">
                <p className="text-sm text-subtle">
                  {blocking.length > 0
                    ? `${blocking.length} required left`
                    : missing.length > 0
                      ? `Ready to check. ${missing.length} ${missing.length === 1 ? 'detail' : 'details'} can follow after you send.`
                      : 'Ready to check.'}
                </p>
                <Button
                  onClick={continueToReview}
                  loading={navigating}
                  className="rounded-full bg-ink text-white shadow-none hover:bg-ink/90"
                >
                  Continue to check and send
                  <ArrowRight aria-hidden />
                </Button>
              </div>
            </div>
          </main>
        </SkuCatalogContext>
      </ApproversContext>
    </BrandsContext>
  );
}

function SectionCard({
  section,
  data,
  requester,
  requesterHint,
  requestId,
  uploadUrl,
  onUploadsChange,
  showErrors,
  missingSet,
  suggestions,
  onChange,
  onRemove,
  generated,
  aside,
}: {
  /** What the form suggests for priority, freedom and language, to say when an answer differs. */
  suggestions?: Partial<Record<string, CoreSuggestion>>;
  /** Extra help shown above the fields, e.g. suggested dates. */
  aside?: ReactNode;
  section: FormSection;
  data: RequestFormData;
  requester: string;
  requesterHint?: string;
  requestId: string;
  uploadUrl?: string;
  onUploadsChange: (uploads: NonNullable<RequestFormData['uploads']>) => void;
  showErrors: boolean;
  missingSet: Set<string>;
  onChange: (s: FormSection, fieldId: string, v: FieldValue) => void;
  onRemove?: () => void;
  /** The AI-written questions: each can be removed, and removed ones brought back. */
  generated?: {
    removable: Set<string>;
    removedCount: number;
    onRemove: (fieldId: string) => void;
    onRestore: () => void;
  };
}) {
  const isPiece = section.pieceIndex !== undefined;
  const [open, setOpen] = useState(!isPiece || section.pieceIndex === 0);
  const answered = section.fields.filter((f) => isFilled(sectionValue(data, section, f.id))).length;

  return (
    <motion.section
      layout="position"
      id={`section-${section.id}`}
      className="scroll-mt-24 rounded-3xl bg-card p-6 shadow-(--shadow-card) sm:p-8"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            {section.eyebrow}
          </div>
          <h2 className="mt-1 text-[22px] font-semibold">{section.title}</h2>
          {section.intro && (
            <p className="mt-1 text-[15px] text-muted-foreground">{section.intro}</p>
          )}
        </div>
        {isPiece && (
          <div className="flex shrink-0 items-center gap-1">
            {onRemove && (
              <Button
                variant="ghost"
                size="icon"
                onClick={onRemove}
                aria-label={`Remove ${section.title}`}
              >
                <Trash2 />
              </Button>
            )}
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setOpen((o) => !o)}
              aria-expanded={open}
            >
              {open ? 'Collapse' : `Fill in · ${answered}/${section.fields.length}`}
              <ChevronDown className={cn('transition-transform', open && 'rotate-180')} />
            </Button>
          </div>
        )}
      </div>
      {aside}
      {section.tip && (
        <div className="mt-4 flex gap-2 rounded-2xl bg-accent px-4 py-3 text-[15px] text-accent-foreground">
          <Lightbulb className="mt-0.5 size-4 shrink-0" aria-hidden />
          {section.tip}
        </div>
      )}
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="grid gap-x-5 gap-y-6 pt-6 sm:grid-cols-2">
              <AnimatePresence initial={false} mode="popLayout">
                {section.fields.map((field) => {
                  const id = fieldAnchor(section.id, field.id);
                  const invalid = showErrors && missingSet.has(`${section.id}:${field.id}`);
                  const meta = section.pieceIndex === undefined ? data.meta?.[field.id] : undefined;
                  const removable = generated?.removable.has(field.id);
                  return (
                    <motion.div
                      key={field.id}
                      id={id}
                      data-field={section.pieceIndex === undefined ? field.id : undefined}
                      layout
                      initial={{ opacity: 0, scale: 0.98 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.98, transition: { duration: 0.15 } }}
                      className={cn(
                        'group/field min-w-0 scroll-mt-28 space-y-2',
                        field.half ? 'sm:col-span-1' : 'sm:col-span-2',
                      )}
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <label
                          id={`${id}-input-label`}
                          htmlFor={`${id}-input`}
                          className="block text-[15px] font-medium"
                        >
                          {field.label}
                          {field.required && <span className="ml-0.5 text-destructive">*</span>}
                        </label>
                        {meta && <SourceBadge source={meta.source} />}
                        {removable && (
                          <button
                            type="button"
                            onClick={() => generated!.onRemove(field.id)}
                            aria-label={`Remove the question “${field.label}”`}
                            title="Remove this question"
                            className="ml-auto flex size-7 items-center justify-center rounded-full text-muted-foreground transition-all duration-200 ease-(--ease-apple) hover:bg-muted hover:text-foreground focus-visible:opacity-100 focus-visible:ring-4 focus-visible:ring-ring/25 focus-visible:outline-none sm:opacity-0 sm:group-focus-within/field:opacity-100 sm:group-hover/field:opacity-100"
                          >
                            <X className="size-4" aria-hidden />
                          </button>
                        )}
                      </div>
                      <FieldControl
                        id={`${id}-input`}
                        field={field}
                        value={sectionValue(data, section, field.id)}
                        onChange={(v) => onChange(section, field.id, v)}
                        requester={requester}
                        invalid={invalid}
                        requestId={requestId}
                        uploadUrl={uploadUrl}
                        uploads={data.uploads ?? []}
                        onUploadsChange={onUploadsChange}
                      />
                      <AnimatePresence initial={false}>
                        {invalid && (
                          <motion.p
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                            className="overflow-hidden text-sm text-destructive"
                          >
                            This one is required.
                          </motion.p>
                        )}
                      </AnimatePresence>
                      {meta?.note && !invalid && (
                        <p className="text-sm text-[#8a4b00] dark:text-[#ffb35c]">{meta.note}</p>
                      )}
                      {(() => {
                        // A suggested answer the requester changed: say what was suggested.
                        const s = suggestions?.[field.id];
                        const value = sectionValue(data, section, field.id);
                        if (
                          !s ||
                          isPiece ||
                          !SUGGESTED_FIELDS.has(field.id) ||
                          meta?.source === 'ai' ||
                          !isFilled(value) ||
                          value === s.value ||
                          invalid
                        )
                          return null;
                        return (
                          <p className="text-sm text-muted-foreground">
                            Changed from the suggestion ({s.value}). {s.reason}
                          </p>
                        );
                      })()}
                      {field.hint && field.kind !== 'file' && !invalid && (
                        <p className="text-sm text-muted-foreground">
                          {field.id === F.requester && requesterHint ? requesterHint : field.hint}
                        </p>
                      )}
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>
            {generated && generated.removedCount > 0 && (
              <button
                type="button"
                onClick={generated.onRestore}
                className="mt-6 inline-flex items-center gap-1.5 text-[15px] font-medium text-primary hover:underline"
              >
                <RotateCcw className="size-4" aria-hidden />
                Bring back {generated.removedCount} removed{' '}
                {generated.removedCount === 1 ? 'question' : 'questions'}
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.section>
  );
}

const SOURCE_LABEL: Record<FieldSource, string> = {
  chat: 'From the chat',
  notes: 'From your notes',
  ai: 'AI suggestion',
};

function SourceBadge({ source }: { source: FieldSource }) {
  return (
    <span
      className={cn(
        'rounded-full px-2 py-0.5 text-xs font-medium',
        source !== 'ai'
          ? 'bg-accent text-accent-foreground'
          : 'bg-[#fff1df] text-[#8a4b00] dark:bg-[#3a2a12] dark:text-[#ffb35c]',
      )}
    >
      {SOURCE_LABEL[source]}
    </span>
  );
}

function AddPiece({ onAdd }: { onAdd: (type: string) => void }) {
  return (
    <section className="rounded-3xl border border-dashed border-input p-6 sm:p-8">
      <div className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
        Pieces
      </div>
      <h2 className="mt-1 text-[22px] font-semibold">Add a piece</h2>
      <p className="mt-1 text-[15px] text-muted-foreground">
        Each piece keeps its own type, specs and quantity.
      </p>
      <div className="mt-5 flex flex-wrap gap-2">
        {CAMPAIGN_PIECE_TYPES.map((id) => (
          <Button key={id} variant="outline" size="sm" onClick={() => onAdd(id)}>
            <Plus aria-hidden />
            {getWorkType(id)!.name}
          </Button>
        ))}
      </div>
    </section>
  );
}

function PanelCard({
  icon: Icon,
  iconClass,
  title,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  iconClass?: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-3xl bg-card p-5 shadow-(--shadow-card)">
      <div className="mb-2 flex items-center gap-2">
        <Icon className={cn('size-4 text-muted-foreground', iconClass)} />
        <h3 className="text-[15px] font-semibold">{title}</h3>
      </div>
      {children}
    </div>
  );
}

function SaveIndicator({ state }: { state: SaveState }) {
  const text = {
    idle: 'Draft',
    saving: 'Saving…',
    saved: 'Draft saved',
    error: 'Couldn’t save, retrying',
  }[state];
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.span
        key={state}
        initial={{ opacity: 0, y: 2 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -2 }}
        transition={{ duration: 0.15 }}
        className={cn('text-sm', state === 'error' ? 'text-destructive' : 'text-muted-foreground')}
        role="status"
      >
        {text}
      </motion.span>
    </AnimatePresence>
  );
}

/** "This is how long it usually takes us, so I suggest…", with a button to take the dates. */
function DatesAdvice({
  reason,
  tight,
  current,
  suggested,
  onUse,
}: {
  reason: string;
  tight: boolean;
  current: { firstDraft?: string; finalFiles?: string };
  suggested: { firstDraft: string; finalFiles: string };
  onUse: () => void;
}) {
  const same =
    current.firstDraft === suggested.firstDraft && current.finalFiles === suggested.finalFiles;
  return (
    <div
      className={cn(
        'mt-4 flex gap-3 rounded-2xl px-4 py-3 text-[15px]',
        tight
          ? 'bg-[#fff1df] text-[#8a4b00] dark:bg-[#3a2a12] dark:text-[#ffb35c]'
          : 'bg-accent text-accent-foreground',
      )}
    >
      <CalendarClock className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="flex-1">
        <p>{reason}</p>
        {!same && (
          <Button size="sm" variant="secondary" className="mt-2" onClick={onUse}>
            Use the suggested {current.finalFiles && !tight ? 'first draft' : 'dates'}
          </Button>
        )}
      </div>
    </div>
  );
}

const DATES_NOTE = 'Suggested from how long similar work took the team';

/** The draft with suggested dates when it has no dates yet. */
function withSuggestedDates(data: RequestFormData, timing?: TypeTiming | null): RequestFormData {
  if (!timing || isFilled(data.values[F.firstDraft]) || isFilled(data.values[F.finalFiles]))
    return data;
  const s = suggestDates(timing, todayInTexas());
  return {
    ...data,
    values: { ...data.values, [F.firstDraft]: s.firstDraft, [F.finalFiles]: s.finalFiles },
    meta: {
      ...data.meta,
      [F.firstDraft]: { source: 'ai', note: DATES_NOTE },
      [F.finalFiles]: { source: 'ai', note: DATES_NOTE },
    },
  };
}
