'use client';

import {
  brandCodes,
  findBrand,
  formatDate,
  MULTI_BRAND_CODE,
  type Approver,
  type Brand,
  type FieldDef,
  type FieldValue,
  type SkuProduct,
  type UploadedFileRef,
} from '@creative-hub/core';
import { CalendarClock, CheckCircle2, Circle, Hourglass } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useMemo, useState, useTransition } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

import { ApproversContext, BrandsContext, FieldControl } from './field-controls';
import { SkuCatalogContext } from './products-picker';

export interface StartInfoView {
  items: { id: string; label: string; done: boolean }[];
  complete: boolean;
  /** The dates the request was sent with, and the ones suggested once the info was all in. */
  sent: { firstDraft?: string; finalFiles?: string };
  suggestion?: { firstDraft?: string; finalFiles?: string; workingDays: number };
  decision?: { accepted: boolean };
}

export interface OpenFieldView {
  id: string;
  label: string;
  /** The form's question; absent for a question of the project manager (answered in words). */
  field?: FieldDef;
  value?: FieldValue;
}

type Result = { ok: true } | { ok: false; error: string };

const filled = (v: FieldValue | undefined) =>
  v !== undefined && (Array.isArray(v) ? v.length > 0 : v.trim().length > 0);

/**
 * A request sent with details still missing: what the team waits on, a form for the requester
 * to add it, and for the project manager the new dates to confirm once everything is in.
 */
export function StartInfoPanel({
  requestId,
  info,
  open,
  canFill,
  canDecide,
  requester,
  brands,
  approvers,
  skus,
  brandValue,
  coBrands,
  fill,
  decide,
}: {
  requestId: string;
  info: StartInfoView;
  /** The open items as questions; empty for someone who only watches. */
  open: OpenFieldView[];
  canFill: boolean;
  canDecide: boolean;
  requester: string;
  brands: Brand[];
  approvers: Approver[];
  skus: SkuProduct[];
  brandValue?: FieldValue;
  coBrands?: FieldValue;
  /** Absent for someone who only watches (a guest on the status page). */
  fill?: (input: {
    answers: Record<string, FieldValue>;
    uploads: UploadedFileRef[];
  }) => Promise<Result>;
  decide?: (accept: boolean) => Promise<Result>;
}) {
  const router = useRouter();
  const [answers, setAnswers] = useState<Record<string, FieldValue>>({});
  const [uploads, setUploads] = useState<UploadedFileRef[]>([]);
  const [saving, startSave] = useTransition();
  const [deciding, startDecide] = useTransition();
  const [choice, setChoice] = useState<boolean | null>(null);

  const skuCatalog = useMemo(() => {
    const own = brandCodes(brandValue).flatMap((c) => {
      const b = findBrand(brands, c);
      return b ? [b.name, ...b.aliases] : [];
    });
    const co = [coBrands ?? []].flat().flatMap((v) => v.split(/[,;\n]/));
    return {
      products: skus,
      requestBrands: [...own, ...co].map((n) => n.trim()).filter(Boolean),
      everyBrand: brandCodes(brandValue).includes(MULTI_BRAND_CODE),
    };
  }, [skus, brands, brandValue, coBrands]);

  const done = info.items.filter((i) => i.done).length;
  const ready = Object.values(answers).some(filled);

  function save() {
    if (!fill) return;
    startSave(async () => {
      const res = await fill({ answers, uploads });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setAnswers({});
      setUploads([]);
      toast.success('Sent to the creative team');
      router.refresh();
    });
  }

  function decideDates(accept: boolean) {
    if (!decide) return;
    setChoice(accept);
    startDecide(async () => {
      const res = await decide(accept);
      if (!res.ok) toast.error(res.error);
      else toast.success(accept ? 'New dates set' : 'Dates stay as they are');
      router.refresh();
    });
  }

  const date = (v?: string) => (v ? formatDate(v) : null);
  const toDecide = info.complete && !!info.suggestion && !info.decision;

  return (
    <section
      aria-labelledby="start-info"
      className="rounded-3xl bg-card p-5 shadow-(--shadow-card) sm:p-6"
    >
      <div className="flex items-start gap-3">
        {info.complete ? (
          <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" aria-hidden />
        ) : (
          <Hourglass className="mt-0.5 size-5 shrink-0 text-[#b25000]" aria-hidden />
        )}
        <div className="min-w-0">
          <h2 id="start-info" className="text-[17px] font-semibold">
            {info.complete ? 'All the info is in' : 'Waiting on info'}
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {info.complete
              ? 'The creative team has everything it needs to start.'
              : `${done} of ${info.items.length} arrived. The team can’t start until the rest arrives, and the timeline counts from that day.`}
          </p>
        </div>
      </div>

      <ul className="mt-4 space-y-1.5">
        {info.items.map((item) => (
          <li key={item.id} className="flex items-start gap-2 text-[15px]">
            {item.done ? (
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
            ) : (
              <Circle className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
            )}
            <span className={cn(item.done && 'text-muted-foreground line-through')}>
              {item.label}
              <span className="sr-only">{item.done ? ' (arrived)' : ' (missing)'}</span>
            </span>
          </li>
        ))}
      </ul>

      {canFill && fill && open.length > 0 && (
        <BrandsContext value={brands}>
          <ApproversContext value={approvers}>
            <SkuCatalogContext value={skuCatalog}>
              <div className="mt-6 space-y-6 border-t border-border pt-6">
                <p className="text-sm text-muted-foreground">
                  Add what you have. You don’t need all of it at once.
                </p>
                {open.map((o) => {
                  const id = `start-${o.id}`;
                  const value = answers[o.id] ?? o.value;
                  return (
                    <div key={o.id} className="space-y-2">
                      <label htmlFor={id} className="block text-[15px] font-medium">
                        {o.label}
                      </label>
                      {o.field?.hint && (
                        <p className="text-sm text-muted-foreground">{o.field.hint}</p>
                      )}
                      {o.field ? (
                        <FieldControl
                          id={id}
                          field={o.field}
                          value={value}
                          onChange={(v) => setAnswers((a) => ({ ...a, [o.id]: v }))}
                          requester={requester}
                          requestId={requestId}
                          uploads={uploads}
                          onUploadsChange={setUploads}
                        />
                      ) : (
                        <textarea
                          id={id}
                          rows={2}
                          maxLength={2000}
                          value={typeof value === 'string' ? value : ''}
                          onChange={(e) => setAnswers((a) => ({ ...a, [o.id]: e.target.value }))}
                          className="w-full rounded-xl border border-input bg-background px-4 py-3 text-[16px] outline-none focus-visible:ring-4 focus-visible:ring-ring/25"
                        />
                      )}
                    </div>
                  );
                })}
                <div className="flex justify-end">
                  <Button onClick={save} loading={saving} disabled={!ready}>
                    Send to the team
                  </Button>
                </div>
              </div>
            </SkuCatalogContext>
          </ApproversContext>
        </BrandsContext>
      )}

      {info.complete && info.suggestion && (
        <div className="mt-6 rounded-2xl bg-secondary p-4">
          <div className="flex items-start gap-3">
            <CalendarClock className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
            <div className="min-w-0 flex-1 text-[15px]">
              <p className="font-medium">
                {info.decision
                  ? info.decision.accepted
                    ? 'New dates set by the project manager'
                    : 'The project manager kept the original dates'
                  : 'New dates suggested'}
              </p>
              <p className="mt-1 text-muted-foreground">
                The info took {info.suggestion.workingDays} working{' '}
                {info.suggestion.workingDays === 1 ? 'day' : 'days'} to arrive.
                {!info.decision &&
                  (canDecide
                    ? ' Nothing moves until you decide.'
                    : ' The project manager decides; nothing has moved yet.')}
              </p>
              <dl className="mt-3 grid gap-x-6 gap-y-2 sm:grid-cols-2">
                {(
                  [
                    ['First draft', info.sent.firstDraft, info.suggestion.firstDraft],
                    ['Final files', info.sent.finalFiles, info.suggestion.finalFiles],
                  ] as const
                )
                  .filter(([, , to]) => to)
                  .map(([label, from, to]) => (
                    <div key={label}>
                      <dt className="text-[12px] font-medium tracking-wide text-muted-foreground uppercase">
                        {label}
                      </dt>
                      <dd className="mt-0.5">
                        {from && <span className="text-muted-foreground">{date(from)} → </span>}
                        <span className="font-medium">{date(to)}</span>
                      </dd>
                    </div>
                  ))}
              </dl>
              {toDecide && canDecide && decide && (
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button
                    onClick={() => decideDates(true)}
                    loading={deciding && choice === true}
                    disabled={deciding}
                  >
                    Use the new dates
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => decideDates(false)}
                    loading={deciding && choice === false}
                    disabled={deciding}
                  >
                    Keep the original dates
                  </Button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
