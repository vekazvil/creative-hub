'use client';

import { CUSTOM_TYPE_ID, getWorkType, type RequestStatus } from '@creative-hub/core';
import { Check, UserPlus, UserRound } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import Link from 'next/link';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';

import { hubButton, hubInput, hubLabel, hubQuietButton } from '@/components/app/hub-field';
import { HubIcon } from '@/components/app/hub-icon';
import { StatusPill } from '@/components/request/request-bits';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

import {
  createLink,
  setLinkActive,
  setReporter as saveReporter,
  type ReporterForm,
} from './actions';

/** Name, email and company of the person a link is for. */
function ReporterFields({
  value,
  onChange,
  idPrefix,
  focus = false,
}: {
  value: ReporterForm;
  onChange: (next: ReporterForm) => void;
  idPrefix: string;
  focus?: boolean;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <div>
        <label htmlFor={`${idPrefix}-name`} className={hubLabel}>
          Reporter’s name
        </label>
        <Input
          id={`${idPrefix}-name`}
          value={value.name}
          onChange={(e) => onChange({ ...value, name: e.target.value })}
          maxLength={80}
          required
          autoFocus={focus}
          autoComplete="off"
          placeholder="e.g. Maria Lopez"
          className={hubInput}
        />
      </div>
      <div>
        <label htmlFor={`${idPrefix}-email`} className={hubLabel}>
          Reporter’s email
        </label>
        <Input
          id={`${idPrefix}-email`}
          type="email"
          value={value.email}
          onChange={(e) => onChange({ ...value, email: e.target.value })}
          maxLength={200}
          required
          autoComplete="off"
          placeholder="maria@agency.com"
          className={hubInput}
        />
      </div>
      <div>
        <label htmlFor={`${idPrefix}-company`} className={hubLabel}>
          Company <span className="font-normal text-subtle">(optional)</span>
        </label>
        <Input
          id={`${idPrefix}-company`}
          value={value.company ?? ''}
          onChange={(e) => onChange({ ...value, company: e.target.value })}
          maxLength={80}
          autoComplete="off"
          placeholder="e.g. H-E-B"
          className={hubInput}
        />
      </div>
    </div>
  );
}

const EMPTY_REPORTER: ReporterForm = { name: '', email: '', company: '' };

/**
 * A new link is made for one reporter: the person outside Creative Hub who will use it. They
 * get the request's emails and show as the reporter on what they send. `focus`: opened from the
 * sidebar's "New public link", so the first field is ready to type in.
 */
export function CreateLink({ focus = false }: { focus?: boolean }) {
  const [reporter, setReporter] = useState<ReporterForm>(EMPTY_REPORTER);
  const [label, setLabel] = useState('');
  const [pending, start] = useTransition();

  return (
    <form
      className="space-y-4 rounded-[18px] bg-white p-5 sm:p-7"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await createLink(label, reporter);
          if ('error' in res) {
            toast.error(res.error);
            return;
          }
          setLabel('');
          setReporter(EMPTY_REPORTER);
          toast.success('Link created. Copy it and share it with the reporter.');
        });
      }}
    >
      <div>
        <h2 className="text-[22px] leading-[1.2] font-normal tracking-[-0.02em] text-ink">
          New link
        </h2>
        <p className="mt-1 text-sm text-subtle">
          Who is it for? The reporter gets an email when their request is sent, when a draft is
          ready and when it’s delivered.
        </p>
      </div>
      <ReporterFields value={reporter} onChange={setReporter} idPrefix="new-link" focus={focus} />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="sm:flex-1">
          <label htmlFor="link-label" className={hubLabel}>
            What it’s for <span className="font-normal text-subtle">(optional)</span>
          </label>
          <Input
            id="link-label"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            maxLength={80}
            placeholder="e.g. H-E-B team or Pizza Expo agency"
            className={hubInput}
          />
        </div>
        <Button type="submit" loading={pending} className={hubButton}>
          {!pending && <HubIcon name="plus-sm" box={16} />}
          Create link
        </Button>
      </div>
    </form>
  );
}

/** For a link made before reporters existed: name who it is for. */
function AddReporter({ linkId }: { linkId: string }) {
  const [open, setOpen] = useState(false);
  const [reporter, setReporter] = useState<ReporterForm>(EMPTY_REPORTER);
  const [pending, start] = useTransition();
  if (!open)
    return (
      <Button
        variant="secondary"
        size="sm"
        className={hubQuietButton}
        onClick={() => setOpen(true)}
      >
        <UserPlus aria-hidden />
        Add reporter
      </Button>
    );
  return (
    <form
      className="w-full space-y-3 rounded-2xl border border-hairline p-4"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await saveReporter(linkId, reporter);
          if ('error' in res) {
            toast.error(res.error);
            return;
          }
          setOpen(false);
          toast.success('Reporter added to the link.');
        });
      }}
    >
      <ReporterFields value={reporter} onChange={setReporter} idPrefix={`link-${linkId}`} focus />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(false)}>
          Cancel
        </Button>
        <Button
          type="submit"
          size="sm"
          loading={pending}
          className="bg-ink text-white hover:bg-ink/90"
        >
          Save reporter
        </Button>
      </div>
    </form>
  );
}

interface LinkView {
  id: string;
  label: string | null;
  reporter: { name: string; email: string; company: string | null } | null;
  url: string;
  active: boolean;
  createdAt: string;
  started: number;
  sent: number;
  requests: {
    id: string;
    title: string | null;
    workType: string;
    status: string;
    updatedAt: string;
  }[];
}

const day = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const typeName = (id: string) =>
  id === CUSTOM_TYPE_ID ? 'Form built by AI' : (getWorkType(id)?.name ?? id);

export function LinkCard({ link }: { link: LinkView }) {
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState(false);
  const [toggling, startToggle] = useTransition();

  async function copy() {
    try {
      await navigator.clipboard.writeText(link.url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      toast.error('Couldn’t copy. Select the link and copy it by hand.');
    }
  }

  const notSent = link.started - link.sent;
  return (
    <article
      className={cn(
        'flex flex-col gap-[22px] rounded-[18px] bg-white px-5 pt-7 pb-5 transition-opacity sm:px-7',
        !link.active && 'opacity-60',
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex min-w-0 items-center gap-2.5">
            <HubIcon name="link-lg" className="text-ink" />
            <h2 className="truncate text-[28px] leading-[1.2] font-light tracking-[-0.025em] text-ink">
              {link.label || link.reporter?.name || 'Untitled link'}
            </h2>
            <span
              className={cn(
                'inline-flex h-[25px] shrink-0 items-center gap-1.5 rounded-full px-[11px] text-xs font-medium',
                link.active ? 'bg-mint text-ink' : 'bg-field text-subtle',
              )}
            >
              <span aria-hidden className="size-1.5 rounded-full bg-current" />
              {link.active ? 'On' : 'Off'}
            </span>
          </div>
          {link.reporter ? (
            <p className="mt-1.5 flex min-w-0 items-center gap-1.5 text-sm">
              <UserRound className="size-4 shrink-0 text-subtle" aria-hidden />
              <span className="text-subtle">Reporter</span>
              <span className="truncate font-medium text-ink" title={link.reporter.email}>
                {link.reporter.name}
              </span>
              <span className="truncate text-subtle">
                · {link.reporter.email}
                {link.reporter.company ? ` · ${link.reporter.company}` : ''}
              </span>
            </p>
          ) : (
            <p className="mt-1.5 text-sm text-subtle">No reporter yet</p>
          )}
          <p className="mt-1.5 text-sm text-subtle">
            Created {day.format(new Date(link.createdAt))}
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          loading={toggling}
          className={hubQuietButton}
          onClick={() =>
            startToggle(async () => {
              await setLinkActive(link.id, !link.active);
              toast.success(
                link.active ? 'Link turned off. It no longer opens.' : 'Link is on again.',
              );
            })
          }
        >
          {link.active ? 'Turn off' : 'Turn on'}
        </Button>
      </div>

      {!link.reporter && <AddReporter linkId={link.id} />}

      <div className="flex min-h-[52px] items-center gap-2.5 rounded-full bg-field py-1.5 pr-1.5 pl-[18px]">
        <code
          className={cn(
            'min-w-0 flex-1 truncate font-sans text-sm',
            link.active ? 'text-ink' : 'text-faint line-through',
          )}
        >
          {link.url}
        </code>
        {link.active && (
          <>
            <a
              href={link.url}
              target="_blank"
              rel="noreferrer"
              aria-label="Open the link"
              className="flex size-10 shrink-0 items-center justify-center rounded-full text-ink transition-colors outline-none hover:bg-hairline focus-visible:ring-4 focus-visible:ring-ink/15"
            >
              <HubIcon name="external" />
            </a>
            <button
              type="button"
              onClick={copy}
              aria-live="polite"
              className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full bg-ink px-[18px] text-sm font-medium text-white transition-all outline-none hover:bg-ink/90 focus-visible:ring-4 focus-visible:ring-ink/20 active:scale-[0.97]"
            >
              {copied ? (
                <Check className="size-[15px]" aria-hidden />
              ) : (
                <HubIcon name="copy" box={15} />
              )}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-[18px]">
        <dl className="flex gap-1 overflow-hidden rounded-xl">
          <Stat
            label="Started"
            value={link.started}
            block="bg-periwinkle text-ink"
            number="text-iris"
          />
          <Stat label="Sent" value={link.sent} block="bg-pine text-white" number="text-mint" />
          <Stat
            label="Not sent yet"
            value={notSent}
            block="bg-plum text-white"
            number="text-rose"
          />
        </dl>
        {link.requests.length > 0 && (
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            className="inline-flex items-center gap-2 rounded-full p-2 text-[15px] font-medium text-ink outline-none hover:text-ink/70 focus-visible:ring-4 focus-visible:ring-ink/15"
          >
            {open ? 'Hide requests' : `Show requests (${link.requests.length})`}
            <HubIcon
              name="chev-down"
              box={16}
              className={cn('transition-transform', open && 'rotate-180')}
            />
          </button>
        )}
      </div>

      <AnimatePresence initial={false}>
        {open && (
          <motion.ul
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            {link.requests.map((r) => (
              <li key={r.id} className="border-t border-hairline first:border-t-0">
                <Link
                  href={`/requests/${r.id}`}
                  className="group flex items-center justify-between gap-4 py-3 outline-none focus-visible:bg-field"
                >
                  <span className="min-w-0">
                    <span
                      className={cn(
                        'block truncate text-[15px] font-medium group-hover:underline',
                        r.title ? 'text-ink' : 'text-subtle',
                      )}
                    >
                      {r.title || 'Untitled request'}
                    </span>
                    <span className="mt-[3px] block truncate text-[13px] text-subtle">
                      {typeName(r.workType)} · updated {day.format(new Date(r.updatedAt))}
                    </span>
                  </span>
                  <StatusPill
                    className="shrink-0"
                    request={{
                      status: r.status as RequestStatus,
                      firstDraftOn: null,
                      finalFilesOn: null,
                    }}
                  />
                </Link>
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </article>
  );
}

/** One count of a link as a coloured block: what it counts above, the number below. */
function Stat({
  label,
  value,
  block,
  number,
}: {
  label: string;
  value: number;
  block: string;
  number: string;
}) {
  return (
    <div className={cn('flex h-[72px] w-[120px] flex-col justify-between px-3 py-2.5', block)}>
      <dt className="text-xs leading-[15px] font-medium">{label}</dt>
      <dd
        className={cn(
          'text-[30px] leading-none font-light tracking-[-0.035em] tabular-nums',
          number,
        )}
      >
        {value}
      </dd>
    </div>
  );
}
