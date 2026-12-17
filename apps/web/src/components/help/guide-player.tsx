'use client';

import {
  ArrowLeft,
  ArrowRight,
  Check,
  ExternalLink,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';

import { hubPage } from '@/components/app/hub-field';
import type { HelpGuide, HelpStep } from '@/lib/help/types';
import { cn } from '@/lib/utils';

import { useHelpDone } from './progress';

/** How far the screenshot moves in on the part being explained. */
const ZOOM = 1.7;

const pill =
  'inline-flex h-[44px] shrink-0 items-center justify-center gap-2 rounded-full px-5 text-[15px] font-medium transition-all duration-200 ease-(--ease-apple) outline-none focus-visible:ring-4 focus-visible:ring-ink/20 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-40';

/**
 * One guide, played step by step. Each step shows the real screen; "Next" moves a numbered
 * marker from one part of it to the next (and, with "Zoom in" on, the picture moves in on it),
 * so the reader sees exactly where to look and click. The arrow keys do the same.
 */
export function GuidePlayer({
  guide,
  base,
  position,
  total,
  next,
  initialStep = 0,
}: {
  guide: HelpGuide;
  /** Where the Help pages live for this reader. */
  base: string;
  /** This guide's place among the reader's guides, e.g. 2 of 6. */
  position: number;
  total: number;
  next?: { slug: string; title: string };
  initialStep?: number;
}) {
  const steps = guide.steps;
  const [stepIndex, setStepIndex] = useState(Math.min(Math.max(initialStep, 0), steps.length - 1));
  const [pointIndex, setPointIndex] = useState(0);
  const [finished, setFinished] = useState(false);
  // The whole screen by default, so the reader sees where the part sits; "Zoom in" moves closer
  // and stays on until it is switched off.
  const [zoom, setZoom] = useState(false);
  const { markDone } = useHelpDone();
  const currentChip = useRef<HTMLButtonElement>(null);
  // When this step came up, to tell a real click on the zoom button from a stray one.
  const openedAt = useRef(0);
  useEffect(() => {
    openedAt.current = performance.now();
  }, [stepIndex]);

  const step = steps[stepIndex]!;
  const lastPoint = Math.max(step.points.length - 1, 0);
  const atStart = stepIndex === 0 && pointIndex === 0;

  // Every stop of the guide, to show how far along the reader is.
  const stopsBefore = steps
    .slice(0, stepIndex)
    .reduce((n, s) => n + Math.max(s.points.length, 1), 0);
  const stops = steps.reduce((n, s) => n + Math.max(s.points.length, 1), 0);
  const progress = finished ? 1 : (stopsBefore + pointIndex + 1) / stops;

  const goStep = useCallback(
    (index: number, point = 0) => {
      setFinished(false);
      setStepIndex(index);
      setPointIndex(point);
    },
    [setPointIndex],
  );

  const forward = useCallback(() => {
    if (finished) return;
    if (pointIndex < lastPoint) setPointIndex(pointIndex + 1);
    else if (stepIndex < steps.length - 1) goStep(stepIndex + 1);
    else {
      setFinished(true);
      markDone(`${guide.audience}:${guide.slug}`);
    }
  }, [finished, pointIndex, lastPoint, stepIndex, steps.length, goStep, markDone, guide]);

  const back = useCallback(() => {
    if (finished) {
      setFinished(false);
      return;
    }
    if (pointIndex > 0) setPointIndex(pointIndex - 1);
    else if (stepIndex > 0) {
      const previous = steps[stepIndex - 1]!;
      goStep(stepIndex - 1, Math.max(previous.points.length - 1, 0));
    }
  }, [finished, pointIndex, stepIndex, steps, goStep]);

  // On a narrow screen the steps scroll sideways: keep the current one in view.
  useEffect(() => {
    currentChip.current?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [stepIndex]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        forward();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        back();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [forward, back]);

  return (
    <main className={cn(hubPage, 'gap-5')}>
      <div>
        <Link
          href={base}
          className="inline-flex items-center gap-1.5 rounded-full text-sm font-medium text-subtle transition-colors outline-none hover:text-ink focus-visible:ring-4 focus-visible:ring-ink/15"
        >
          <ArrowLeft aria-hidden className="size-4" /> Help
        </Link>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
          <h1 className="text-[32px] leading-[1.08] font-light tracking-[-0.035em] text-ink sm:text-[44px]">
            {guide.title}
          </h1>
          <p className="pb-1.5 text-sm text-subtle">
            Guide {position} of {total} · about {guide.minutes} min
          </p>
        </div>
      </div>

      {/* The steps of the guide. Select one to jump to it. */}
      <div className="overflow-hidden rounded-[18px] border border-hairline bg-white">
        <ol className="flex [scrollbar-width:none] gap-1 overflow-x-auto p-1.5">
          {steps.map((s, i) => {
            const current = !finished && i === stepIndex;
            const passed = finished || i < stepIndex;
            return (
              <li key={s.title} className="shrink-0 grow">
                <button
                  type="button"
                  onClick={() => goStep(i)}
                  ref={current ? currentChip : undefined}
                  aria-current={current ? 'step' : undefined}
                  className={cn(
                    'flex h-11 w-full min-w-max items-center gap-2.5 rounded-[13px] pr-4 pl-2 text-left text-sm font-medium whitespace-nowrap transition-colors duration-200 outline-none focus-visible:ring-4 focus-visible:ring-ink/15',
                    current ? 'bg-ink text-white' : 'text-subtle hover:bg-field hover:text-ink',
                  )}
                >
                  <span
                    className={cn(
                      'flex size-7 shrink-0 items-center justify-center rounded-full text-[13px] font-semibold tabular-nums',
                      current
                        ? 'bg-white text-ink'
                        : passed
                          ? 'bg-mint text-white'
                          : 'bg-field text-ink',
                    )}
                  >
                    {passed ? <Check aria-hidden className="size-3.5" strokeWidth={3} /> : i + 1}
                  </span>
                  {s.title}
                </button>
              </li>
            );
          })}
        </ol>
        <div
          className="h-[3px] bg-hairline"
          role="progressbar"
          aria-label="Progress through this guide"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress * 100)}
        >
          <div
            className="h-full bg-tangerine transition-[width] duration-500 ease-(--ease-apple)"
            style={{ width: `${progress * 100}%` }}
          />
        </div>
      </div>

      {finished ? (
        <Finished guide={guide} base={base} next={next} onAgain={() => goStep(0)} />
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
          <StepText
            step={step}
            stepIndex={stepIndex}
            stepCount={steps.length}
            pointIndex={pointIndex}
            onPoint={setPointIndex}
          />
          <Stage
            // A new step starts its picture afresh instead of sliding from the last one.
            key={stepIndex}
            step={step}
            pointIndex={pointIndex}
            onPoint={setPointIndex}
            zoom={zoom}
            onZoom={() => {
              // A second click meant for the link that led here must not land on this button.
              if (performance.now() - openedAt.current > 800) setZoom((z) => !z);
            }}
          />
        </div>
      )}

      {/* Always in reach, whatever the height of the step: Back and Next float at the bottom. */}
      {!finished && (
        <div className="sticky bottom-4 z-20 flex w-[calc(100%-64px)] items-center gap-3 rounded-full border border-line bg-white/90 p-1.5 shadow-(--shadow-float) backdrop-blur lg:mx-auto lg:w-full lg:max-w-[620px]">
          <button
            type="button"
            onClick={back}
            disabled={atStart}
            className={cn(pill, 'bg-field text-ink hover:bg-hairline')}
          >
            <ArrowLeft aria-hidden className="size-4" /> Back
          </button>
          <p className="min-w-0 flex-1 truncate text-center text-[13px] text-subtle">
            <span className="font-medium text-ink">
              Step {stepIndex + 1} of {steps.length}
            </span>
            {step.points.length > 1 && (
              <span className="hidden sm:inline">
                {' '}
                · part {pointIndex + 1} of {step.points.length}
              </span>
            )}
            <span className="hidden text-faint md:inline"> · ← → keys work too</span>
          </p>
          <button
            type="button"
            onClick={forward}
            className={cn(pill, 'bg-ink text-white hover:bg-ink/90')}
          >
            {stepIndex === steps.length - 1 && pointIndex === lastPoint
              ? 'Finish'
              : pointIndex === lastPoint
                ? 'Next step'
                : 'Next'}
            <ArrowRight aria-hidden className="size-4" />
          </button>
        </div>
      )}
    </main>
  );
}

/** The words of a step: what the screen is, and its parts as a numbered list. */
function StepText({
  step,
  stepIndex,
  stepCount,
  pointIndex,
  onPoint,
}: {
  step: HelpStep;
  stepIndex: number;
  stepCount: number;
  pointIndex: number;
  onPoint: (index: number) => void;
}) {
  return (
    <section
      aria-live="polite"
      className="order-2 flex flex-col rounded-[18px] border border-hairline bg-white p-6 lg:order-1 lg:p-7"
    >
      <p className="text-[13px] font-semibold tracking-[0.04em] text-[#b45a00] uppercase">
        Step {stepIndex + 1} of {stepCount}
      </p>
      <h2 className="mt-2 text-[26px] leading-[1.15] font-medium tracking-[-0.025em] text-ink">
        {step.title}
      </h2>
      <p className="mt-2 text-[15px] leading-[1.5] text-subtle">{step.lead}</p>

      {step.points.length > 0 && (
        <ol className="mt-5 flex flex-col gap-1.5">
          {step.points.map((point, i) => {
            const active = i === pointIndex;
            return (
              <li key={point.title}>
                <button
                  type="button"
                  onClick={() => onPoint(i)}
                  aria-current={active ? 'true' : undefined}
                  className={cn(
                    'flex w-full gap-3 rounded-[14px] p-3 text-left transition-colors duration-200 outline-none focus-visible:ring-4 focus-visible:ring-ink/15',
                    active ? 'bg-field' : 'hover:bg-field/60',
                  )}
                >
                  <span
                    className={cn(
                      'mt-px flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums transition-colors duration-200',
                      active ? 'bg-tangerine text-ink' : 'bg-field text-subtle',
                    )}
                  >
                    {i + 1}
                  </span>
                  <span className="min-w-0">
                    <span
                      className={cn(
                        'block text-[15px] leading-6 font-medium',
                        active ? 'text-ink' : 'text-subtle',
                      )}
                    >
                      {point.title}
                    </span>
                    {/* Only the part being explained is spelled out, so the list stays short. */}
                    <span
                      className={cn(
                        'grid transition-[grid-template-rows,opacity] duration-300 ease-(--ease-apple)',
                        active ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
                      )}
                    >
                      <span className="overflow-hidden">
                        <span className="block pt-1 text-sm leading-[1.5] text-subtle">
                          {point.text}
                        </span>
                      </span>
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      )}

      {step.note && (
        <p className="mt-5 rounded-[14px] bg-peach/40 px-4 py-3 text-sm leading-[1.5] text-ink">
          <span className="font-semibold">Good to know. </span>
          {step.note}
        </p>
      )}

      {step.tryIt && (
        <Link
          href={step.tryIt.href}
          target="_blank"
          className="mt-5 inline-flex items-center gap-1.5 self-start rounded-full text-sm font-medium text-ink underline underline-offset-4 outline-none hover:text-ink/70 focus-visible:ring-4 focus-visible:ring-ink/15"
        >
          {step.tryIt.label} in a new tab <ExternalLink aria-hidden className="size-3.5" />
        </Link>
      )}
    </section>
  );
}

/** The picture of a step, with a numbered marker on each part the step explains. */
function Stage({
  step,
  pointIndex,
  onPoint,
  zoom,
  onZoom,
}: {
  step: HelpStep;
  pointIndex: number;
  onPoint: (index: number) => void;
  zoom: boolean;
  onZoom: () => void;
}) {
  if (!step.shot) return <NoPicture step={step} />;

  const point = step.points[pointIndex];
  const placed = point?.x !== undefined && point?.y !== undefined;
  const scale = zoom && placed ? ZOOM : 1;
  // Scale around the marker, written as a move and a scale so the browser can glide between two.
  const fx = (point?.x ?? 50) / 100;
  const fy = (point?.y ?? 50) / 100;
  const transform = `translate(${fx * (1 - scale) * 100}%, ${fy * (1 - scale) * 100}%) scale(${scale})`;

  return (
    <figure className="order-1 lg:sticky lg:top-5 lg:order-2">
      <div
        className="relative overflow-hidden rounded-[18px] border border-line bg-white shadow-(--shadow-card)"
        style={{ aspectRatio: `${step.shot.width} / ${step.shot.height}` }}
      >
        <div
          className="absolute inset-0 origin-top-left transition-transform duration-700 ease-(--ease-apple)"
          style={{ transform }}
        >
          <Image
            src={step.shot.src}
            alt={step.shot.alt}
            fill
            priority
            sizes="(min-width: 1024px) 1400px, 200vw"
            placeholder={step.shot.blurDataURL ? 'blur' : 'empty'}
            blurDataURL={step.shot.blurDataURL}
            className="object-cover select-none"
            draggable={false}
          />
          {/* A soft light on the part being explained; the rest of the screen steps back. */}
          {placed && (
            <div
              aria-hidden
              className="absolute inset-0 transition-[background] duration-500"
              style={{
                background: `radial-gradient(circle at ${point.x}% ${point.y}%, transparent 0, transparent 14%, rgb(30 32 35 / 0.1) 42%)`,
              }}
            />
          )}
          {step.points.map((p, i) =>
            p.x === undefined || p.y === undefined ? null : (
              <button
                key={p.title}
                type="button"
                onClick={() => onPoint(i)}
                aria-label={`${i + 1}. ${p.title}`}
                aria-current={i === pointIndex ? 'true' : undefined}
                className="group absolute outline-none"
                style={{
                  left: `${p.x}%`,
                  top: `${p.y}%`,
                  // Markers keep their size while the picture grows under them.
                  transform: `translate(-50%, -50%) scale(${1 / scale})`,
                  transition: 'transform 700ms var(--ease-apple)',
                  zIndex: i === pointIndex ? 2 : 1,
                }}
              >
                {i === pointIndex ? (
                  // A ring around the part itself, so it stays readable, with its number beside.
                  <span className="relative block size-12">
                    <span
                      aria-hidden
                      className="absolute inset-0 animate-ping rounded-full border-2 border-tangerine [animation-duration:1.8s]"
                    />
                    <span
                      aria-hidden
                      className="absolute inset-0 rounded-full border-[3px] border-tangerine shadow-[0_0_0_2px_rgb(255_255_255/0.9),0_4px_14px_rgb(0_0_0/0.25)] group-focus-visible:border-ink"
                    />
                    <span className="absolute -top-2 -left-2 flex size-6 items-center justify-center rounded-full bg-tangerine text-xs font-semibold text-ink tabular-nums ring-2 ring-white">
                      {i + 1}
                    </span>
                  </span>
                ) : (
                  <span className="flex size-6 items-center justify-center rounded-full bg-ink/85 text-[11px] font-semibold text-white tabular-nums shadow-[0_2px_10px_rgb(0_0_0/0.28)] ring-2 ring-white transition-colors duration-300 group-hover:bg-ink group-focus-visible:ring-4 group-focus-visible:ring-ink/40">
                    {i + 1}
                  </span>
                )}
              </button>
            ),
          )}
        </div>

        {placed && (
          <button
            type="button"
            onClick={onZoom}
            aria-pressed={zoom}
            className="absolute right-3 bottom-3 z-10 inline-flex h-9 items-center gap-1.5 rounded-full bg-white/95 px-3 text-[13px] font-medium text-ink shadow-[0_1px_6px_rgb(0_0_0/0.18)] backdrop-blur transition-colors outline-none hover:bg-white focus-visible:ring-4 focus-visible:ring-ink/20"
          >
            {zoom ? (
              <>
                <ZoomOut aria-hidden className="size-4" /> Whole screen
              </>
            ) : (
              <>
                <ZoomIn aria-hidden className="size-4" /> Zoom in
              </>
            )}
          </button>
        )}
      </div>
      <figcaption className="mt-2.5 px-1 text-[13px] text-faint">
        {step.shot.alt} · Example data; your screen shows your own.
      </figcaption>
    </figure>
  );
}

/** A step without a screen to show: two answers side by side, or just its words on a card. */
function NoPicture({ step }: { step: HelpStep }) {
  if (step.lanes) {
    return (
      <div className="order-1 grid gap-4 sm:grid-cols-2 lg:order-2">
        {step.lanes.map((lane) => (
          <div
            key={lane.tag}
            className={cn(
              'flex min-h-[260px] flex-col rounded-[18px] p-7',
              lane.tone === 'sky' ? 'bg-sky' : 'bg-peach',
            )}
          >
            <p className="text-[13px] font-semibold tracking-[0.04em] text-ink/70 uppercase">
              {lane.tag}
            </p>
            <h3 className="mt-auto pt-10 text-[30px] leading-[1.1] font-light tracking-[-0.03em] text-ink">
              {lane.title}
            </h3>
            <p className="mt-3 text-[15px] leading-[1.5] text-ink">{lane.text}</p>
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className="order-1 flex min-h-[260px] flex-col justify-end rounded-[18px] bg-sky p-7 lg:order-2">
      <p className="text-[13px] font-semibold tracking-[0.04em] text-ink/70 uppercase">
        No picture for this one
      </p>
      <p className="mt-3 max-w-md text-[26px] leading-[1.15] font-light tracking-[-0.03em] text-ink">
        {step.lead}
      </p>
    </div>
  );
}

/** The end of a guide: where to try it for real, and what to read next. */
function Finished({
  guide,
  base,
  next,
  onAgain,
}: {
  guide: HelpGuide;
  base: string;
  next?: { slug: string; title: string };
  onAgain: () => void;
}) {
  return (
    <section className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="flex min-h-[340px] flex-col rounded-[18px] bg-pine p-7 text-white sm:p-9">
        <span className="flex size-12 items-center justify-center rounded-[14px] bg-mint">
          <Check aria-hidden className="size-6" strokeWidth={2.5} />
        </span>
        <h2 className="mt-auto pt-10 text-[40px] leading-[1.05] font-light tracking-[-0.035em] sm:text-[56px]">
          Guide done
        </h2>
        <p className="mt-3 max-w-xl text-[17px] leading-[1.5] text-white/85">{guide.done.text}</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href={guide.done.href}
            className={cn(pill, 'bg-white text-ink hover:bg-white/90 focus-visible:ring-white/40')}
          >
            {guide.done.label} <ArrowRight aria-hidden className="size-4" />
          </Link>
          <button
            type="button"
            onClick={onAgain}
            className={cn(
              pill,
              'bg-white/10 text-white hover:bg-white/20 focus-visible:ring-white/40',
            )}
          >
            <RotateCcw aria-hidden className="size-4" /> Go through it again
          </button>
        </div>
      </div>
      <div className="flex flex-col gap-5">
        {next && (
          <Link
            href={`${base}/${next.slug}`}
            className="group flex flex-1 flex-col rounded-[18px] bg-peach p-6 outline-none focus-visible:ring-4 focus-visible:ring-ink/20"
          >
            <span className="text-[13px] font-medium text-ink/75">Next guide</span>
            <span className="mt-auto flex items-end justify-between gap-3 pt-10">
              <span className="text-[26px] leading-[1.1] font-light tracking-[-0.03em] text-ink">
                {next.title}
              </span>
              <span className="flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-tangerine text-ink transition-transform duration-300 ease-(--ease-apple) group-hover:translate-x-1">
                <ArrowRight aria-hidden className="size-5" />
              </span>
            </span>
          </Link>
        )}
        <Link
          href={base}
          className="flex items-center justify-between rounded-[18px] border border-hairline bg-white p-6 text-[15px] font-medium text-ink outline-none hover:bg-field focus-visible:ring-4 focus-visible:ring-ink/15"
        >
          All guides <ArrowRight aria-hidden className="size-4" />
        </Link>
      </div>
    </section>
  );
}
