'use client';

import { Check, Download, Loader2, X } from 'lucide-react';
import { useMemo, useState, useTransition } from 'react';
import { toast } from 'sonner';

import { hubButton, hubInput, hubLabel } from '@/components/app/hub-field';
import { HubIcon } from '@/components/app/hub-icon';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

import { createApprover, deleteApprover, editApprover, importFromMonday } from './actions';

interface Person {
  id: string;
  name: string;
  email: string;
  title: string | null;
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('');
}

const plain = (s: string) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Column widths of the list, shared by the heading and the rows. */
const COLS = { role: 'hidden w-[180px] shrink-0 md:block', actions: 'flex w-[150px] shrink-0' };

/** Add a person, then the list with its tools: search and import the team from Monday. */
export function ApproversBoard({ people }: { people: Person[] }) {
  const [query, setQuery] = useState('');

  const shown = useMemo(() => {
    const q = plain(query.trim());
    if (!q) return people;
    return people.filter((p) => plain(`${p.name} ${p.title ?? ''} ${p.email}`).includes(q));
  }, [people, query]);

  return (
    <>
      <AddPerson />

      <div className="flex flex-wrap items-center gap-2.5">
        <label className="relative block min-w-52 flex-1 sm:max-w-[320px]">
          <span className="sr-only">Search people</span>
          <HubIcon
            name="search-lg"
            className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-subtle"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name, role or email"
            className="h-11 w-full rounded-full bg-white pr-4 pl-11 text-sm text-foreground outline-none placeholder:text-subtle focus:ring-4 focus:ring-ink/10 [&::-webkit-search-cancel-button]:appearance-none"
          />
        </label>
        <span className="mr-auto text-[13px] text-subtle tabular-nums">
          {shown.length === people.length
            ? `${people.length} ${people.length === 1 ? 'person' : 'people'}`
            : `${shown.length} of ${people.length}`}
        </span>
        <ImportFromMonday />
      </div>

      {people.length === 0 ? (
        <div className="rounded-[18px] bg-white px-6 py-14 text-center">
          <p className="text-[17px] font-medium text-ink">No one here yet</p>
          <p className="mt-1 text-[15px] text-subtle">
            Import the team from Monday, or add the first person yourself.
          </p>
        </div>
      ) : shown.length === 0 ? (
        <p className="rounded-[18px] bg-white px-6 py-10 text-center text-[15px] text-subtle">
          Nobody matches “{query.trim()}”.
        </p>
      ) : (
        <div className="rounded-[18px] bg-white px-4 py-3 sm:px-7">
          <div
            aria-hidden
            className="flex items-center gap-3.5 border-b border-hairline py-3 text-[11px] font-semibold tracking-[0.06em] text-subtle uppercase"
          >
            <span className="w-10 shrink-0" />
            <span className="min-w-0 flex-1">Approver</span>
            <span className={COLS.role}>Role</span>
            <span className={COLS.actions} />
          </div>
          <ul>
            {shown.map((p) => (
              <li key={p.id} className="border-b border-hairline last:border-b-0">
                <PersonRow person={p} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

function AddPerson() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [title, setTitle] = useState('');
  const [error, setError] = useState('');
  const [pending, start] = useTransition();

  return (
    <form
      className="rounded-[18px] bg-white p-5 sm:p-7"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await createApprover({ name, email, title });
          if (!res.ok) {
            setError(res.error);
            return;
          }
          toast.success(`${name.trim()} is on the list.`);
          setError('');
          setName('');
          setEmail('');
          setTitle('');
        });
      }}
    >
      <div className="flex flex-col gap-3 md:flex-row md:items-end">
        <div className="min-w-0 flex-1">
          <label className={hubLabel} htmlFor="approver-name">
            Name
          </label>
          <Input
            id="approver-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={120}
            required
            placeholder="Full name"
            className={hubInput}
          />
        </div>
        <div className="min-w-0 flex-1">
          <label className={hubLabel} htmlFor="approver-email">
            Email
          </label>
          <Input
            id="approver-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            placeholder="name@company.com"
            className={hubInput}
          />
        </div>
        <div className="min-w-0 flex-1">
          <label className={hubLabel} htmlFor="approver-title">
            Role <span className="font-normal text-subtle">(optional)</span>
          </label>
          <Input
            id="approver-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={120}
            placeholder="Role, e.g. Brand manager"
            className={hubInput}
          />
        </div>
        <Button type="submit" loading={pending} className={cn(hubButton, 'px-[26px]')}>
          Add
        </Button>
      </div>
      {error && (
        <p role="alert" className="mt-3 text-sm text-alert">
          {error}
        </p>
      )}
    </form>
  );
}

function PersonRow({ person }: { person: Person }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(person.name);
  const [title, setTitle] = useState(person.title ?? '');
  const [saving, startSave] = useTransition();
  const [removing, startRemove] = useTransition();

  if (editing) {
    return (
      <form
        className="flex flex-col gap-3 py-3.5 md:flex-row md:items-center"
        onSubmit={(e) => {
          e.preventDefault();
          startSave(async () => {
            const res = await editApprover(person.id, { name, title });
            if (!res.ok) {
              toast.error(res.error);
              return;
            }
            setEditing(false);
            toast.success('Saved.');
          });
        }}
      >
        <Input
          aria-label="Name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={120}
          required
          autoFocus
          className={cn(hubInput, 'h-11 md:flex-1')}
        />
        <Input
          aria-label="Role"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={120}
          placeholder="Role, e.g. Brand manager"
          className={cn(hubInput, 'h-11 md:flex-1')}
        />
        <div className="flex shrink-0 gap-1.5">
          <Button
            type="submit"
            size="sm"
            loading={saving}
            className="h-[38px] rounded-full bg-ink px-4 text-[13px] text-white hover:bg-ink/90"
          >
            {!saving && <Check aria-hidden />}
            Save
          </Button>
          <button
            type="button"
            aria-label="Cancel"
            onClick={() => {
              setName(person.name);
              setTitle(person.title ?? '');
              setEditing(false);
            }}
            className="flex size-[38px] items-center justify-center rounded-full bg-field text-ink transition-colors outline-none hover:bg-hairline focus-visible:ring-4 focus-visible:ring-ink/15"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
      </form>
    );
  }

  return (
    <div className={cn('flex items-center gap-3.5 py-3.5', removing && 'opacity-50')}>
      <div
        aria-hidden
        className="flex size-10 shrink-0 items-center justify-center rounded-full bg-periwinkle text-sm font-semibold text-ink"
      >
        {initials(person.name)}
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[15px] leading-[18px] font-medium text-ink">
          {person.name}
        </div>
        <div className="mt-0.5 truncate text-[13px] leading-4 text-subtle">
          {person.email}
          {person.title && <span className="md:hidden"> · {person.title}</span>}
        </div>
      </div>
      <div className={cn(COLS.role, 'truncate text-sm text-ink')}>{person.title || '–'}</div>
      <div className={cn(COLS.actions, 'items-center justify-end gap-1.5')}>
        <button
          type="button"
          aria-label={`Edit ${person.name}`}
          onClick={() => setEditing(true)}
          className="inline-flex h-[38px] items-center gap-2 rounded-full border-[1.25px] border-line px-4 text-[13px] font-medium text-ink transition-colors outline-none hover:bg-field focus-visible:ring-4 focus-visible:ring-ink/15"
        >
          <HubIcon name="pencil" box={14} />
          Edit
        </button>
        <button
          type="button"
          aria-label={`Remove ${person.name}`}
          disabled={removing}
          aria-busy={removing || undefined}
          onClick={() => {
            if (!confirm(`Remove ${person.name} from the list?`)) return;
            startRemove(async () => {
              await deleteApprover(person.id);
              toast.success(`${person.name} removed.`);
            });
          }}
          className="flex size-[38px] items-center justify-center rounded-full bg-field text-ink transition-colors outline-none hover:bg-alert hover:text-white focus-visible:ring-4 focus-visible:ring-ink/15 disabled:cursor-default"
        >
          {removing ? (
            <Loader2 className="size-[15px] animate-spin" aria-hidden />
          ) : (
            <HubIcon name="trash" box={15} />
          )}
        </button>
      </div>
    </div>
  );
}

/** Brings in the people from the team's Monday account, the same list as Monday's people picker. */
function ImportFromMonday() {
  const [pending, start] = useTransition();
  return (
    <Button
      variant="outline"
      loading={pending}
      className="h-11 rounded-full border-0 bg-white px-5 text-sm font-medium text-ink shadow-none hover:bg-field"
      onClick={() =>
        start(async () => {
          const res = await importFromMonday();
          if (!res.ok) toast.error(res.error);
          else
            toast.success(
              res.added
                ? `Added ${res.added} ${res.added === 1 ? 'person' : 'people'} from Monday.`
                : 'Everyone from Monday is already on the list.',
            );
        })
      }
    >
      {!pending && <Download aria-hidden />}
      Import from Monday
    </Button>
  );
}
