'use client';

import { ChevronDown, Search, SlidersHorizontal, X } from 'lucide-react';
import { useId, useMemo, useState } from 'react';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { WorkCard } from '@/lib/my-work';
import { cn } from '@/lib/utils';

import { TaskCard } from './task-card';

/** Cards shown before "Show more"; the filters run over every task. */
const PAGE = 30;

type Sort = 'due' | 'name';
const SORTS: { id: Sort; label: string }[] = [
  { id: 'due', label: 'Due soonest' },
  { id: 'name', label: 'Name' },
];
type Only = 'all' | 'late' | 'blocked';

const due = (c: WorkCard) => c.finalDeadline ?? c.draftDue ?? '9999';
const options = (values: string[]) =>
  [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b));

/** One filter in the panel: its name above, a menu with "any" and the values on the board. */
function Pick({
  label,
  value,
  all,
  choices,
  onChange,
}: {
  label: string;
  value: string;
  all: string;
  choices: string[];
  onChange: (value: string) => void;
}) {
  return (
    <div className="min-w-0">
      <p className="mb-1 px-1 text-[12px] font-medium text-muted-foreground">{label}</p>
      <DropdownMenu>
        <DropdownMenuTrigger
          className={cn(
            'group flex h-10 w-full items-center justify-between gap-2 rounded-xl px-3 text-left text-[14px] transition-colors outline-none focus-visible:ring-4 focus-visible:ring-ring/25',
            value
              ? 'bg-accent font-medium text-accent-foreground'
              : 'bg-muted/70 text-foreground/80 hover:bg-muted',
          )}
        >
          <span className="truncate">{value || all}</span>
          <ChevronDown
            className="size-4 shrink-0 opacity-60 transition-transform group-data-[state=open]:rotate-180"
            aria-hidden
          />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          sideOffset={6}
          className="max-h-80 w-(--radix-dropdown-menu-trigger-width) min-w-52 overflow-y-auto rounded-2xl border-0 p-1.5 shadow-(--shadow-float) ring-1 ring-black/5 dark:ring-white/10"
        >
          <DropdownMenuRadioGroup value={value} onValueChange={onChange}>
            <DropdownMenuRadioItem value="" className="rounded-lg py-1.5 text-[14px]">
              {all}
            </DropdownMenuRadioItem>
            {choices.map((c) => (
              <DropdownMenuRadioItem key={c} value={c} className="rounded-lg py-1.5 text-[14px]">
                {c}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

/**
 * The admin's view of everyone's open tasks. In sight: All, Late and Blocked. Behind the filter
 * button: search by name, who is on it (in any role), status, priority and the order.
 */
export function BoardTasks({ cards, today }: { cards: WorkCard[]; today: string }) {
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const [only, setOnly] = useState<Only>('all');
  const [query, setQuery] = useState('');
  const [person, setPerson] = useState('');
  const [status, setStatus] = useState('');
  const [priority, setPriority] = useState('');
  const [sort, setSort] = useState<Sort>('due');
  const [shown, setShown] = useState(PAGE);

  const people = useMemo(() => options(cards.flatMap((c) => c.people)), [cards]);
  const statuses = useMemo(() => options(cards.map((c) => c.status)), [cards]);
  const priorities = useMemo(() => options(cards.map((c) => c.priority)), [cards]);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return cards
      .filter(
        (c) =>
          (only !== 'late' || due(c) < today) &&
          (only !== 'blocked' || c.blockers.length > 0) &&
          (!person || c.people.includes(person)) &&
          (!status || c.status === status) &&
          (!priority || c.priority === priority) &&
          (!q || c.name.toLowerCase().includes(q)),
      )
      .sort((a, b) =>
        sort === 'name' ? a.name.localeCompare(b.name) : due(a).localeCompare(due(b)),
      );
  }, [cards, only, person, status, priority, query, sort, today]);

  // What is set in the panel, as chips that stay in sight when it is closed.
  const active = [
    query.trim() && { key: 'q', text: `“${query.trim()}”`, clear: () => setQuery('') },
    person && { key: 'p', text: person, clear: () => setPerson('') },
    status && { key: 's', text: status, clear: () => setStatus('') },
    priority && { key: 'r', text: `${priority} priority`, clear: () => setPriority('') },
    sort !== 'due' && { key: 'o', text: 'Sorted by name', clear: () => setSort('due') },
  ].filter((a): a is { key: string; text: string; clear: () => void } => !!a);
  const reset = () => {
    setQuery('');
    setPerson('');
    setStatus('');
    setPriority('');
    setSort('due');
    setShown(PAGE);
  };
  const segments: { id: Only; label: string; n: number }[] = [
    { id: 'all', label: 'All', n: cards.length },
    { id: 'late', label: 'Late', n: cards.filter((c) => due(c) < today).length },
    { id: 'blocked', label: 'Blocked', n: cards.filter((c) => c.blockers.length > 0).length },
  ];
  const filtered = list.length !== cards.length;

  return (
    <div className="mt-4">
      <div className="flex items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Show"
          className="inline-flex rounded-full bg-black/[0.05] p-1 dark:bg-white/10"
        >
          {segments.map((g) => (
            <button
              key={g.id}
              type="button"
              aria-pressed={only === g.id}
              onClick={() => (setOnly(g.id), setShown(PAGE))}
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-sm transition-all duration-200',
                only === g.id
                  ? 'bg-background font-medium text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {g.label}
              <span className="text-xs text-muted-foreground tabular-nums">{g.n}</span>
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-controls={panelId}
          aria-label={`Filters${active.length ? ` (${active.length} on)` : ''}`}
          title="Filters"
          className={cn(
            'relative flex size-10 shrink-0 items-center justify-center rounded-full transition-colors',
            open || active.length
              ? 'bg-accent text-accent-foreground'
              : 'text-muted-foreground hover:bg-black/[0.05] hover:text-foreground dark:hover:bg-white/10',
          )}
        >
          <SlidersHorizontal className="size-[18px]" aria-hidden />
          {active.length > 0 && (
            <span className="absolute -top-0.5 -right-0.5 flex size-[18px] items-center justify-center rounded-full bg-primary text-[11px] font-semibold text-primary-foreground tabular-nums">
              {active.length}
            </span>
          )}
        </button>
      </div>

      <div
        id={panelId}
        className={cn(
          'grid transition-[grid-template-rows,opacity] duration-300 ease-(--ease-apple)',
          open ? 'grid-rows-[1fr] opacity-100' : 'pointer-events-none grid-rows-[0fr] opacity-0',
        )}
        inert={!open}
      >
        <div className="overflow-hidden">
          <div className="mt-3 rounded-2xl bg-card p-3 shadow-(--shadow-card)">
            <label className="relative block">
              <span className="sr-only">Search tasks</span>
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden
              />
              <input
                value={query}
                onChange={(e) => (setQuery(e.target.value), setShown(PAGE))}
                placeholder="Search tasks by name"
                className="h-10 w-full rounded-xl bg-muted/70 pr-3 pl-10 text-[15px] outline-none placeholder:text-muted-foreground focus-visible:ring-4 focus-visible:ring-primary/15"
              />
            </label>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Pick
                label="Person"
                all="Anyone"
                value={person}
                choices={people}
                onChange={(v) => (setPerson(v), setShown(PAGE))}
              />
              <Pick
                label="Status"
                all="Any status"
                value={status}
                choices={statuses}
                onChange={(v) => (setStatus(v), setShown(PAGE))}
              />
              <Pick
                label="Priority"
                all="Any priority"
                value={priority}
                choices={priorities}
                onChange={(v) => (setPriority(v), setShown(PAGE))}
              />
              <Pick
                label="Order"
                all={SORTS[0]!.label}
                value={sort === 'due' ? '' : SORTS.find((x) => x.id === sort)!.label}
                choices={SORTS.slice(1).map((x) => x.label)}
                onChange={(v) => setSort(SORTS.find((x) => x.label === v)?.id ?? 'due')}
              />
            </div>
            {active.length > 0 && (
              <div className="mt-3 flex justify-end">
                <button
                  type="button"
                  onClick={reset}
                  className="text-[14px] font-medium text-primary hover:underline"
                >
                  Clear all
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {(active.length > 0 || filtered) && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[13px]">
          {active.map((a) => (
            <span
              key={a.key}
              className="inline-flex items-center gap-1 rounded-full bg-accent py-0.5 pr-1 pl-2.5 font-medium text-accent-foreground"
            >
              {a.text}
              <button
                type="button"
                onClick={() => (a.clear(), setShown(PAGE))}
                aria-label={`Remove ${a.text}`}
                className="flex size-5 items-center justify-center rounded-full hover:bg-black/10 dark:hover:bg-white/15"
              >
                <X className="size-3.5" aria-hidden />
              </button>
            </span>
          ))}
          <span className="px-1 text-muted-foreground" aria-live="polite">
            {list.length} of {cards.length}
          </span>
        </div>
      )}

      {list.length === 0 ? (
        <p className="mt-4 rounded-3xl bg-card px-6 py-10 text-center text-[15px] text-muted-foreground shadow-(--shadow-card)">
          No task matches these filters.
        </p>
      ) : (
        <ul className="mt-4 space-y-3">
          {list.slice(0, shown).map((c) => (
            <TaskCard key={c.id} card={c} today={today} />
          ))}
        </ul>
      )}
      {list.length > shown && (
        <button
          type="button"
          onClick={() => setShown((n) => n + PAGE)}
          className="mt-4 inline-flex h-9 items-center rounded-full bg-black/[0.05] px-4 text-sm font-medium transition-colors hover:bg-black/[0.08] dark:bg-white/10"
        >
          Show {Math.min(PAGE, list.length - shown)} more
        </button>
      )}
    </div>
  );
}
