'use client';

import { ArrowRight, Check, ChevronDown, Search, X } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState, type ReactNode } from 'react';

import { hubPage } from '@/components/app/hub-field';
import type { HelpCard, HelpCardGroup } from '@/lib/help/cards';
import type { HelpFaq } from '@/lib/help/types';
import { cn } from '@/lib/utils';

import { HelpIcon, TONES } from './help-icon';
import { useHelpDone } from './progress';

/** A titled part of the Help page. */
export function HelpSection({
  id,
  title,
  lead,
  children,
}: {
  id?: string;
  title: string;
  lead?: string;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-label={title} className="scroll-mt-6">
      <h2 className="text-[26px] leading-[1.15] font-medium tracking-[-0.025em] text-ink">
        {title}
      </h2>
      {lead && <p className="mt-1.5 max-w-3xl text-[15px] leading-[1.5] text-subtle">{lead}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}

/**
 * The Help page: a search over everything this reader may see, their guides as cards, and their
 * common questions. The parts in between (what happens after sending, practice, the quiz) are
 * passed in and step aside while a search is on.
 */
export function HelpBrowser({
  role,
  base,
  groups,
  faqs,
  jumps,
  contact,
  guest = false,
  children,
}: {
  role: string;
  base: string;
  groups: HelpCardGroup[];
  faqs: HelpFaq[];
  /** Links to the parts of the page, shown under the search. */
  jumps: { id: string; label: string }[];
  contact?: { label: string; href: string };
  guest?: boolean;
  children: ReactNode;
}) {
  const [query, setQuery] = useState('');
  const { done } = useHelpDone();
  const q = query.trim().toLowerCase();

  const all = useMemo(() => groups.flatMap((g) => g.cards), [groups]);
  const doneCount = all.filter((c) => done.includes(c.id)).length;
  const first = all.find((c) => !done.includes(c.id)) ?? all[0];

  // With a search on: the guides that mention it, each with the steps where it comes up.
  const found = useMemo(() => {
    if (!q) return null;
    const hit = (text: string) => text.toLowerCase().includes(q);
    return {
      guides: all
        .map((card) => ({
          card,
          steps: card.steps.map((s, index) => ({ ...s, index })).filter((s) => s.words.includes(q)),
          self: hit(card.title) || hit(card.lead),
        }))
        .filter((r) => r.self || r.steps.length > 0),
      faqs: faqs.filter((f) => hit(f.question) || hit(f.answer)),
    };
  }, [q, all, faqs]);

  return (
    <main className={cn(hubPage, 'gap-12')}>
      <section className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-h-[340px] flex-col rounded-[18px] border border-hairline bg-white p-7">
          <p className="flex items-center gap-2 text-[13px] leading-4 text-subtle">
            Help
            <span className="rounded-full bg-field px-2.5 py-1 text-xs font-medium text-ink">
              {role}
            </span>
          </p>
          <h1 className="mt-8 text-[34px] leading-[1.1] font-light tracking-[-0.03em] text-faint sm:text-[46px]">
            How Creative Hub works, <span className="font-normal text-ink">step by step.</span>
          </h1>
          <p className="mt-3 max-w-2xl text-[17px] leading-[1.5] text-subtle">
            {guest
              ? 'Short guides for sending a request without an account and following it. Each one shows the real screens and where to click.'
              : 'Short guides made for what you do here. Each one shows the real screens, where to click and what every part is for.'}
          </p>

          <div className="mt-auto pt-7">
            <div className="flex h-[54px] items-center gap-3 rounded-full border border-line bg-field pr-2 pl-5 transition-shadow focus-within:ring-4 focus-within:ring-ink/10">
              <Search aria-hidden className="size-[18px] shrink-0 text-subtle" />
              <label htmlFor="help-search" className="sr-only">
                Search the help
              </label>
              <input
                id="help-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                maxLength={60}
                autoComplete="off"
                placeholder={
                  guest
                    ? 'Search the help, e.g. access key, urgent, draft'
                    : 'Search the help, e.g. draft, urgent, public link'
                }
                className="h-full min-w-0 flex-1 bg-transparent text-[15px] text-ink outline-none placeholder:text-subtle [&::-webkit-search-cancel-button]:appearance-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear the search"
                  className="flex size-9 shrink-0 items-center justify-center rounded-full text-subtle transition-colors outline-none hover:bg-hairline hover:text-ink focus-visible:ring-4 focus-visible:ring-ink/15"
                >
                  <X aria-hidden className="size-4" />
                </button>
              )}
            </div>
            {!q && (
              <nav aria-label="On this page" className="mt-3.5 flex flex-wrap gap-2">
                {jumps.map((jump) => (
                  <a
                    key={jump.id}
                    href={`#${jump.id}`}
                    className="inline-flex h-8 items-center rounded-full border border-line px-3.5 text-[13px] font-medium text-subtle transition-colors outline-none hover:border-ink hover:text-ink focus-visible:ring-4 focus-visible:ring-ink/15"
                  >
                    {jump.label}
                  </a>
                ))}
              </nav>
            )}
          </div>
        </div>

        {first && (
          <Link
            href={`${base}/${first.slug}`}
            className="group flex min-h-[340px] flex-col rounded-[18px] bg-peach p-[26px] outline-none focus-visible:ring-4 focus-visible:ring-ink/20"
          >
            <span className="flex items-start justify-between">
              <span className="text-[13px] leading-4 font-medium text-ink">
                {doneCount === 0
                  ? 'Start here'
                  : doneCount === all.length
                    ? 'All guides done'
                    : `${doneCount} of ${all.length} guides done`}
              </span>
              <span className="flex size-10 items-center justify-center rounded-[10px] bg-tangerine text-ink transition-transform duration-300 ease-(--ease-apple) group-hover:translate-x-1">
                <ArrowRight aria-hidden className="size-5" />
              </span>
            </span>
            <span className="mt-auto block pt-8">
              <span className="block text-[36px] leading-[1.05] font-light tracking-[-0.035em] text-ink">
                {first.title}
              </span>
              <span className="mt-3 block text-sm leading-[1.45] text-ink">
                {first.steps.length} {first.steps.length === 1 ? 'step' : 'steps'} · about{' '}
                {first.minutes} min
              </span>
              <span className="mt-4 flex gap-1" aria-hidden>
                {all.map((c) => (
                  <span
                    key={c.id}
                    className={cn(
                      'h-1.5 flex-1 rounded-full',
                      done.includes(c.id) ? 'bg-ink' : 'bg-ink/15',
                    )}
                  />
                ))}
              </span>
            </span>
          </Link>
        )}
      </section>

      {found ? (
        <HelpSection
          title={`Results for “${query.trim()}”`}
          lead={
            found.guides.length + found.faqs.length === 0
              ? undefined
              : 'Open a guide at the step that mentions it.'
          }
        >
          {found.guides.length + found.faqs.length === 0 ? (
            <div className="rounded-[18px] border border-hairline bg-white p-10 text-center">
              <p className="text-[17px] font-medium text-ink">Nothing in the help mentions that.</p>
              <p className="mt-1.5 text-[15px] text-subtle">
                Try another word
                {guest
                  ? ', or ask the person who shared the link with you.'
                  : ', or send your question with the round Feedback button at the bottom right.'}
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-5">
              {found.guides.length > 0 && (
                <ul className="grid gap-4 md:grid-cols-2">
                  {found.guides.map(({ card, steps }) => (
                    <li
                      key={card.id}
                      className="flex flex-col rounded-[18px] border border-hairline bg-white p-5"
                    >
                      <Link
                        href={`${base}/${card.slug}`}
                        className="flex items-center gap-3 rounded-lg text-[17px] font-medium text-ink outline-none hover:underline focus-visible:ring-4 focus-visible:ring-ink/15"
                      >
                        <span
                          className={cn(
                            'flex size-9 shrink-0 items-center justify-center rounded-[10px]',
                            TONES[card.tone].chip,
                          )}
                        >
                          <HelpIcon name={card.icon} className="size-[18px]" />
                        </span>
                        {card.title}
                      </Link>
                      {steps.length > 0 && (
                        <ul className="mt-3 flex flex-col gap-1">
                          {steps.slice(0, 4).map((s) => (
                            <li key={s.title}>
                              <Link
                                href={`${base}/${card.slug}?step=${s.index + 1}`}
                                className="flex items-center gap-2.5 rounded-xl px-2 py-1.5 text-sm text-subtle transition-colors outline-none hover:bg-field hover:text-ink focus-visible:ring-4 focus-visible:ring-ink/15"
                              >
                                <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-field text-[11px] font-semibold text-ink tabular-nums">
                                  {s.index + 1}
                                </span>
                                {s.title}
                              </Link>
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {found.faqs.length > 0 && <FaqList faqs={found.faqs} open />}
            </div>
          )}
        </HelpSection>
      ) : (
        <>
          {groups.map((group, i) => (
            <HelpSection
              key={group.audience}
              id={i === 0 ? 'guides' : `guides-${group.audience}`}
              title={group.title}
              lead={group.lead}
            >
              <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {group.cards.map((card) => (
                  <li key={card.id}>
                    <GuideCard
                      card={card}
                      href={`${base}/${card.slug}`}
                      done={done.includes(card.id)}
                    />
                  </li>
                ))}
              </ul>
            </HelpSection>
          ))}

          {children}

          {faqs.length > 0 && (
            <HelpSection
              id="questions"
              title="Common questions"
              lead="The things people ask most once a project is running."
            >
              <FaqList faqs={faqs} />
            </HelpSection>
          )}

          <section className="flex flex-col gap-4 rounded-[18px] bg-ink p-7 text-white sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-[26px] leading-[1.15] font-light tracking-[-0.025em]">
                Still stuck?
              </h2>
              <p className="mt-1.5 max-w-2xl text-[15px] leading-[1.5] text-white/75">
                {guest
                  ? 'Ask the person who shared the link with you, or reply to the email you got when your request was sent.'
                  : 'Use the round blue Feedback button at the bottom right of any page. Say what you were doing, and attach a screenshot if it helps.'}
              </p>
            </div>
            {contact && (
              <a
                href={contact.href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-[46px] shrink-0 items-center gap-2 self-start rounded-full bg-white px-5 text-[15px] font-medium text-ink transition-colors outline-none hover:bg-white/90 focus-visible:ring-4 focus-visible:ring-white/40 sm:self-auto"
              >
                {contact.label} <ArrowRight aria-hidden className="size-4" />
              </a>
            )}
          </section>
        </>
      )}
    </main>
  );
}

function GuideCard({ card, href, done }: { card: HelpCard; href: string; done: boolean }) {
  const tone = TONES[card.tone];
  return (
    <Link
      href={href}
      className={cn(
        'group flex h-full min-h-[232px] flex-col rounded-[18px] p-6 transition-transform duration-300 ease-(--ease-apple) outline-none hover:-translate-y-0.5 focus-visible:ring-4 focus-visible:ring-ink/20',
        tone.card,
      )}
    >
      <span className="flex items-start justify-between gap-3">
        <span className={cn('flex size-10 items-center justify-center rounded-[10px]', tone.chip)}>
          <HelpIcon name={card.icon} className="size-5" />
        </span>
        {done ? (
          <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-white/90 px-2.5 text-xs font-medium text-ink">
            <Check aria-hidden className="size-3.5 text-pine" strokeWidth={3} /> Done
          </span>
        ) : (
          <span className={cn('pt-1.5 text-[13px] font-medium', tone.quiet)}>
            {card.steps.length} {card.steps.length === 1 ? 'step' : 'steps'} · {card.minutes} min
          </span>
        )}
      </span>
      <span className="mt-auto block pt-8">
        <span className="block text-[24px] leading-[1.12] font-normal tracking-[-0.025em]">
          {card.title}
        </span>
        <span className={cn('mt-2 block text-sm leading-[1.45]', tone.quiet)}>{card.lead}</span>
      </span>
      <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium">
        {done ? 'Open again' : 'Start'}
        <ArrowRight
          aria-hidden
          className="size-4 transition-transform duration-300 ease-(--ease-apple) group-hover:translate-x-1"
        />
      </span>
    </Link>
  );
}

function FaqList({ faqs, open = false }: { faqs: HelpFaq[]; open?: boolean }) {
  return (
    <ul className="overflow-hidden rounded-[18px] border border-hairline bg-white">
      {faqs.map((faq) => (
        <li key={faq.question} className="border-t border-hairline first:border-t-0">
          <details className="group" open={open}>
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-6 py-4 text-[16px] font-medium text-ink transition-colors outline-none hover:bg-field/60 focus-visible:bg-field [&::-webkit-details-marker]:hidden">
              {faq.question}
              <ChevronDown
                aria-hidden
                className="size-4 shrink-0 text-subtle transition-transform duration-300 ease-(--ease-apple) group-open:rotate-180"
              />
            </summary>
            <p className="max-w-3xl px-6 pb-5 text-[15px] leading-[1.55] text-subtle">
              {faq.answer}
            </p>
          </details>
        </li>
      ))}
    </ul>
  );
}
