'use client';

import { Check, Download, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useMemo, useState, useTransition } from 'react';
import { toast } from 'sonner';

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

/** Avatar tints; one is picked from the name, so a person keeps their color. */
const TINTS = [
  'bg-[#e8f1fc] text-[#0066cc] dark:bg-[#12283f] dark:text-[#6cb4ff]',
  'bg-[#e9f7ef] text-[#1b7f43] dark:bg-[#12301f] dark:text-[#6fd898]',
  'bg-[#fff1df] text-[#a85a00] dark:bg-[#3a2a12] dark:text-[#ffb35c]',
  'bg-[#f3ecfd] text-[#6b3fc9] dark:bg-[#271b40] dark:text-[#b79bf5]',
  'bg-[#fdecef] text-[#c2284a] dark:bg-[#3d1620] dark:text-[#ff8fa6]',
  'bg-[#e6f6f7] text-[#0c7a85] dark:bg-[#10302f] dark:text-[#62d2da]',
];

function tint(name: string) {
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.codePointAt(0)!) >>> 0;
  return TINTS[hash % TINTS.length]!;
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

/** The list with its tools: search, add a person, import the team from Monday. */
export function ApproversBoard({ people }: { people: Person[] }) {
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState(false);

  const shown = useMemo(() => {
    const q = plain(query.trim());
    if (!q) return people;
    return people.filter((p) => plain(`${p.name} ${p.title ?? ''} ${p.email}`).includes(q));
  }, [people, query]);

  return (
    <>
      <div className="mt-8 flex flex-wrap items-center gap-2">
        <div className="relative min-w-52 flex-1">
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            aria-label="Search people"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name, role or email"
            className="h-11 rounded-full bg-card pl-10"
          />
        </div>
        <ImportFromMonday />
        <Button onClick={() => setAdding((a) => !a)} aria-expanded={adding}>
          <Plus aria-hidden />
          Add person
        </Button>
      </div>

      <AnimatePresence initial={false}>
        {adding && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.25, ease: [0.32, 0.72, 0, 1] }}
            className="overflow-hidden"
          >
            <AddPerson onClose={() => setAdding(false)} />
          </motion.div>
        )}
      </AnimatePresence>

      {people.length === 0 ? (
        <div className="mt-6 rounded-3xl bg-card px-6 py-14 text-center shadow-(--shadow-card)">
          <p className="text-[17px] font-semibold">No one here yet</p>
          <p className="mt-1 text-[15px] text-muted-foreground">
            Import the team from Monday, or add the first person yourself.
          </p>
        </div>
      ) : (
        <>
          <div className="mt-6 flex items-baseline justify-between px-1 text-sm text-muted-foreground">
            <span className="tabular-nums">
              {shown.length === people.length
                ? `${people.length} ${people.length === 1 ? 'person' : 'people'}`
                : `${shown.length} of ${people.length}`}
            </span>
          </div>
          {shown.length === 0 ? (
            <p className="mt-2 rounded-3xl bg-card px-6 py-10 text-center text-[15px] text-muted-foreground shadow-(--shadow-card)">
              Nobody matches “{query.trim()}”.
            </p>
          ) : (
            <ul className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {shown.map((p) => (
                <li
                  key={p.id}
                  className="overflow-hidden rounded-2xl bg-card shadow-(--shadow-card)"
                >
                  <PersonRow person={p} />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </>
  );
}

function AddPerson({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [title, setTitle] = useState('');
  const [error, setError] = useState('');
  const [pending, start] = useTransition();

  return (
    <form
      className="mt-4 rounded-3xl bg-card p-5 shadow-(--shadow-card) sm:p-6"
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
      <h2 className="text-[17px] font-semibold">Add a person</h2>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1.5 block text-sm font-medium" htmlFor="approver-name">
            Name
          </label>
          <Input
            id="approver-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={120}
            required
            autoFocus
            placeholder="Ana Ruiz"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-medium" htmlFor="approver-email">
            Email
          </label>
          <Input
            id="approver-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            placeholder="ana@company.com"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="mb-1.5 block text-sm font-medium" htmlFor="approver-title">
            Role or team <span className="font-normal text-muted-foreground">(optional)</span>
          </label>
          <Input
            id="approver-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={120}
            placeholder="Brand manager"
          />
        </div>
      </div>
      {error && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="mt-5 flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onClose}>
          Done
        </Button>
        <Button type="submit" loading={pending}>
          {!pending && <Plus aria-hidden />}
          Add
        </Button>
      </div>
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
        className="flex flex-col gap-3 p-4"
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
          className="h-11"
        />
        <Input
          aria-label="Role or team"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={120}
          placeholder="Role, e.g. Brand manager"
          className="h-11"
        />
        <div className="flex gap-2">
          <Button type="submit" size="sm" loading={saving}>
            {!saving && <Check aria-hidden />}
            Save
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              setName(person.name);
              setTitle(person.title ?? '');
              setEditing(false);
            }}
          >
            <X aria-hidden />
            Cancel
          </Button>
        </div>
      </form>
    );
  }

  return (
    <div
      className={cn(
        'group flex h-full items-center gap-3 px-4 py-3.5 transition-colors duration-200 hover:bg-muted/60',
        removing && 'opacity-50',
      )}
    >
      <div
        aria-hidden
        className={cn(
          'flex size-10 shrink-0 items-center justify-center rounded-full text-[13px] font-semibold',
          tint(person.name),
        )}
      >
        {initials(person.name)}
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[16px] font-medium">{person.name}</div>
        <div className="truncate text-sm text-muted-foreground">
          {person.title ? `${person.title} · ${person.email}` : person.email}
        </div>
      </div>
      {/* Quiet until the row is pointed at or focused; always there on touch screens. */}
      <div className="flex opacity-0 transition-opacity duration-200 group-focus-within:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100">
        <Button
          variant="ghost"
          size="icon"
          aria-label={`Edit ${person.name}`}
          className="text-muted-foreground hover:bg-background hover:text-foreground"
          onClick={() => setEditing(true)}
        >
          <Pencil />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label={`Remove ${person.name}`}
          disabled={removing}
          className="text-muted-foreground hover:bg-background hover:text-destructive"
          onClick={() => {
            if (!confirm(`Remove ${person.name} from the list?`)) return;
            startRemove(async () => {
              await deleteApprover(person.id);
              toast.success(`${person.name} removed.`);
            });
          }}
        >
          <Trash2 />
        </Button>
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
      className="bg-card"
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
