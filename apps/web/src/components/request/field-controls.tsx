'use client';

import {
  approverLabel,
  brandCodes,
  brandLabel,
  CONTACT_ROLES,
  contactEntry,
  contactReachable,
  findApprover,
  findBrand,
  involvedPerson,
  isEmail,
  MAX_OUTSIDE_CONTACTS,
  MERCH_GROUPS,
  parseContact,
  personValue,
  merchItemEntry,
  parseMerchItem,
  projectBrandCode,
  searchApprovers,
  searchBrands,
  type Approver,
  type Brand,
  type FieldDef,
  type OutsideContact,
  type FieldValue,
  type UploadedFileRef,
} from '@creative-hub/core';
import { Check, ChevronsUpDown, FileText, Loader2, Plus, Upload, X } from 'lucide-react';
import { motion } from 'motion/react';
import { createContext, use, useEffect, useId, useMemo, useRef, useState } from 'react';

import { cn } from '@/lib/utils';

import { ProductsPicker } from './products-picker';

const inputBase =
  'w-full rounded-xl border border-input bg-background px-4 text-[16px] transition-[border-color,box-shadow] duration-200 ease-(--ease-apple) outline-none placeholder:text-muted-foreground/70 focus-visible:border-primary focus-visible:ring-4 focus-visible:ring-primary/15';

/** The brand list, loaded on the server and provided by the form. */
export const BrandsContext = createContext<readonly Brand[]>([]);

/** The approvers list (removed ones included, for display), provided by the form. */
export const ApproversContext = createContext<readonly Approver[]>([]);

export interface ControlProps {
  id: string;
  field: FieldDef;
  value: FieldValue | undefined;
  onChange: (value: FieldValue) => void;
  requester: string;
  invalid?: boolean;
  requestId?: string;
  uploadUrl?: string;
  uploads?: UploadedFileRef[];
  onUploadsChange?: (uploads: UploadedFileRef[]) => void;
}

export function FieldControl(props: ControlProps) {
  switch (props.field.kind) {
    case 'textarea':
      return <AutoTextarea {...props} />;
    case 'choice':
      return <Choice {...props} />;
    case 'multi':
      return <Multi {...props} />;
    case 'brand':
      return <BrandPicker {...props} />;
    case 'person':
      return <ApproverPicker {...props} />;
    case 'people':
      return <PeoplePicker {...props} />;
    case 'products':
      return <ProductsPicker {...props} />;
    case 'merch_items':
      return <MerchItems {...props} />;
    case 'contacts':
      return <OutsideContacts {...props} />;
    case 'file':
      return <FilePicker {...props} />;
    case 'auto':
      return (
        <div className="flex h-12 items-center rounded-xl bg-muted px-4 text-[16px] text-muted-foreground">
          {props.requester}
        </div>
      );
    default:
      return (
        <input
          id={props.id}
          type={
            props.field.kind === 'date' ? 'date' : props.field.kind === 'number' ? 'number' : 'text'
          }
          inputMode={props.field.kind === 'number' ? 'numeric' : undefined}
          min={props.field.kind === 'number' ? 0 : undefined}
          value={typeof props.value === 'string' ? props.value : ''}
          onChange={(e) => props.onChange(e.target.value)}
          placeholder={props.field.placeholder}
          aria-invalid={props.invalid || undefined}
          className={cn(inputBase, 'h-12', props.field.kind === 'date' && 'tabular-nums')}
        />
      );
  }
}

function AutoTextarea({ id, field, value, onChange, invalid }: ControlProps) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const text = typeof value === 'string' ? value : '';
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(el.scrollHeight, 96)}px`;
  }, [text]);
  return (
    <textarea
      ref={ref}
      id={id}
      value={text}
      rows={3}
      onChange={(e) => onChange(e.target.value)}
      placeholder={field.placeholder}
      aria-invalid={invalid || undefined}
      className={cn(inputBase, 'resize-none py-3 leading-relaxed')}
    />
  );
}

/** One option: pill buttons that behave as a radio group. */
function Choice({ id, field, value, onChange }: ControlProps) {
  const current = typeof value === 'string' ? value : '';
  return (
    <div role="radiogroup" aria-labelledby={`${id}-label`} className="flex flex-wrap gap-2">
      {field.options!.map((opt) => {
        const on = current === opt;
        return (
          <button
            key={opt}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(on ? '' : opt)}
            className={cn(
              'h-10 rounded-full border px-4 text-[15px] transition-all duration-200 ease-(--ease-apple) focus-visible:ring-4 focus-visible:ring-ring/25 focus-visible:outline-none active:scale-[0.97]',
              on
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-input bg-background hover:border-foreground/30',
            )}
          >
            {opt}
          </button>
        );
      })}
    </div>
  );
}

/** Several options: chips with a check mark. */
function Multi({ id, field, value, onChange }: ControlProps) {
  const selected = Array.isArray(value) ? value : typeof value === 'string' && value ? [value] : [];
  const toggle = (opt: string) =>
    onChange(selected.includes(opt) ? selected.filter((s) => s !== opt) : [...selected, opt]);
  // Options can follow another answer (print methods follow the merch items): a pick that no
  // longer fits stays visible so it can be taken off.
  const options = [...field.options!, ...selected.filter((s) => !field.options!.includes(s))];
  return (
    <div role="group" aria-labelledby={`${id}-label`} className="flex flex-wrap gap-2">
      {options.map((opt) => {
        const on = selected.includes(opt);
        return (
          <button
            key={opt}
            type="button"
            role="checkbox"
            aria-checked={on}
            onClick={() => toggle(opt)}
            className={cn(
              'inline-flex h-10 items-center gap-1.5 rounded-full border px-4 text-[15px] transition-all duration-200 ease-(--ease-apple) focus-visible:ring-4 focus-visible:ring-ring/25 focus-visible:outline-none active:scale-[0.97]',
              on
                ? 'border-primary/40 bg-accent text-accent-foreground'
                : 'border-input bg-background hover:border-foreground/30',
            )}
          >
            <motion.span
              initial={false}
              animate={{ width: on ? 16 : 0, opacity: on ? 1 : 0 }}
              className="inline-flex overflow-hidden"
            >
              <Check className="size-4 shrink-0" strokeWidth={2.5} />
            </motion.span>
            {opt}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Merch items: chips grouped like the list (Apparel, Bags…), several allowed, and the colours of
 * each picked item on its own line. Stored as "T-shirt|black, white".
 */
function MerchItems({ id, field, value, onChange }: ControlProps) {
  // The team's list as it came with the request; the built-in one for a form without it.
  const groups =
    field.itemGroups ??
    MERCH_GROUPS.map((g) => ({ label: g.label, items: g.items.map((i) => i.name) }));
  // An answer typed before the list existed is kept and shown above the chips.
  const legacy = typeof value === 'string' ? value : '';
  const entries = Array.isArray(value) ? value.map(parseMerchItem) : [];
  const picked = new Map(entries.map((e) => [e.item, e.colors]));
  const save = (next: Map<string, string>) =>
    onChange([...next].map(([item, colors]) => merchItemEntry(item, colors)));
  const toggle = (item: string) => {
    const next = new Map(picked);
    if (next.has(item)) next.delete(item);
    else next.set(item, '');
    save(next);
  };
  return (
    <div className="space-y-4">
      {legacy && (
        <p className="rounded-xl bg-muted px-4 py-3 text-[15px] text-muted-foreground">
          Written before the list: {legacy}
        </p>
      )}
      <div role="group" aria-labelledby={`${id}-label`} className="space-y-3">
        {groups.map((group) => (
          <div key={group.label}>
            <p className="mb-1.5 text-[13px] font-medium text-muted-foreground">{group.label}</p>
            <div className="flex flex-wrap gap-2">
              {group.items.map((name) => {
                const on = picked.has(name);
                return (
                  <button
                    key={name}
                    type="button"
                    role="checkbox"
                    aria-checked={on}
                    onClick={() => toggle(name)}
                    className={cn(
                      'inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-[14px] transition-all duration-200 ease-(--ease-apple) focus-visible:ring-4 focus-visible:ring-ring/25 focus-visible:outline-none active:scale-[0.97]',
                      on
                        ? 'border-primary/40 bg-accent text-accent-foreground'
                        : 'border-input bg-background hover:border-foreground/30',
                    )}
                  >
                    {on && <Check className="size-3.5 shrink-0" strokeWidth={2.5} />}
                    {name}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      {picked.size > 0 && (
        <div className="space-y-2">
          {[...picked].map(([item, colors]) => (
            <label key={item} className="flex items-center gap-3">
              <span className="w-28 shrink-0 truncate text-[15px] font-medium">{item}</span>
              <input
                value={colors}
                onChange={(e) => {
                  const next = new Map(picked);
                  next.set(item, e.target.value.replace(/\|/g, '/'));
                  save(next);
                }}
                placeholder="Colors, e.g. black, white"
                aria-label={`Colors for ${item}`}
                className={cn(inputBase, 'h-10')}
              />
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Outside contacts: the retailer rep, the printer, the studio. Every part is optional, so a
 * half-known contact can be written down; one without email and phone says a follow-up comes.
 */
function OutsideContacts({ id, value, onChange }: ControlProps) {
  const rows = Array.isArray(value) ? value.map(parseContact) : [];
  const save = (next: OutsideContact[]) => onChange(next.map(contactEntry));
  const set = (i: number, patch: Partial<OutsideContact>) =>
    save(rows.map((r, n) => (n === i ? { ...r, ...patch } : r)));
  const input = (
    i: number,
    key: 'name' | 'company' | 'email' | 'phone' | 'note',
    label: string,
    placeholder: string,
    type: 'text' | 'email' | 'tel' = 'text',
  ) => (
    <input
      type={type}
      value={rows[i]![key]}
      onChange={(e) => set(i, { [key]: e.target.value.replace(/\|/g, '/') })}
      placeholder={placeholder}
      aria-label={`${label} of contact ${i + 1}`}
      autoComplete="off"
      className={cn(inputBase, 'h-11')}
    />
  );
  return (
    <div role="group" aria-labelledby={`${id}-label`} className="space-y-3">
      {rows.map((row, i) => {
        const named = !!(row.name.trim() || row.company.trim());
        return (
          <div key={i} className="space-y-3 rounded-2xl border border-input p-4">
            <div className="flex items-center gap-2">
              <div role="radiogroup" aria-label={`Kind of contact ${i + 1}`} className="flex gap-2">
                {CONTACT_ROLES.map((role) => {
                  const on = row.role === role;
                  return (
                    <button
                      key={role}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => set(i, { role })}
                      className={cn(
                        'h-9 rounded-full border px-3.5 text-[14px] transition-all duration-200 ease-(--ease-apple) focus-visible:ring-4 focus-visible:ring-ring/25 focus-visible:outline-none active:scale-[0.97]',
                        on
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'border-input bg-background hover:border-foreground/30',
                      )}
                    >
                      {role}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => save(rows.filter((_, n) => n !== i))}
                aria-label={`Remove contact ${i + 1}`}
                title="Remove this contact"
                className="ml-auto flex size-8 items-center justify-center rounded-full text-muted-foreground transition-colors duration-200 hover:bg-muted hover:text-foreground focus-visible:ring-4 focus-visible:ring-ring/25 focus-visible:outline-none"
              >
                <X className="size-4" aria-hidden />
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {input(i, 'name', 'Name', 'Name, e.g. Mike')}
              {input(i, 'company', 'Company', 'Company, e.g. Walmart')}
              {input(i, 'email', 'Email', 'Email, if you have it', 'email')}
              {input(i, 'phone', 'Phone', 'Phone, if you have it', 'tel')}
            </div>
            {input(i, 'note', 'Note', 'Anything else, e.g. email to follow')}
            {named && !contactReachable(row) && (
              <p className="text-sm text-muted-foreground">
                No email or phone yet. That is fine: the team gets a follow-up task for it.
              </p>
            )}
          </div>
        );
      })}
      {rows.length < MAX_OUTSIDE_CONTACTS && (
        <button
          type="button"
          onClick={() =>
            save([
              ...rows,
              { role: 'Retailer', name: '', company: '', email: '', phone: '', note: '' },
            ])
          }
          className="inline-flex h-10 items-center gap-1.5 rounded-full border border-input bg-background px-4 text-[15px] transition-all duration-200 ease-(--ease-apple) hover:border-foreground/30 focus-visible:ring-4 focus-visible:ring-ring/25 focus-visible:outline-none active:scale-[0.97]"
        >
          <Plus className="size-4" aria-hidden />
          {rows.length ? 'Add another contact' : 'Add a contact'}
        </button>
      )}
    </div>
  );
}

/**
 * Searchable brand list (combobox), several brands allowed. Stores the brand codes; an older
 * answer with one code still shows.
 */
function BrandPicker({ id, field, value, onChange, invalid }: ControlProps) {
  const listId = useId();
  const brands = use(BrandsContext);
  const codes = useMemo(() => brandCodes(value), [value]);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const wrap = useRef<HTMLDivElement>(null);

  const options = useMemo(() => searchBrands(brands, query), [brands, query]);
  const multi = codes.length > 1 ? findBrand(brands, projectBrandCode(codes)!) : undefined;

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  // The list stays open so several brands can be picked in a row.
  const toggle = (c: string) => {
    onChange(codes.includes(c) ? codes.filter((x) => x !== c) : [...codes, c]);
    setQuery('');
  };

  return (
    <div ref={wrap} className="relative">
      <div className="relative">
        <input
          id={id}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={
            open && options[active] ? `${listId}-${options[active].brand.code}` : undefined
          }
          aria-invalid={invalid || undefined}
          value={query}
          placeholder={codes.length ? 'Add another brand' : field.placeholder}
          onFocus={() => {
            setOpen(true);
            setActive(0);
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
            setActive(0);
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setOpen(true);
              setActive((a) => Math.min(a + 1, options.length - 1));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActive((a) => Math.max(a - 1, 0));
            } else if (e.key === 'Enter' && open && options[active]) {
              e.preventDefault();
              toggle(options[active].brand.code);
            } else if (e.key === 'Backspace' && !query && codes.length) {
              toggle(codes.at(-1)!);
            } else if (e.key === 'Escape') {
              setOpen(false);
            }
          }}
          className={cn(inputBase, 'h-12 pr-10')}
        />
        <ChevronsUpDown className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
      </div>
      {codes.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {codes.map((c) => {
            const b = findBrand(brands, c);
            const label = b ? brandLabel(b) : c;
            return (
              <li
                key={c}
                className="flex min-w-0 items-center gap-1 rounded-full bg-muted py-1 pr-1 pl-3 text-[14px]"
              >
                <span className="truncate">{label}</span>
                <button
                  type="button"
                  aria-label={`Remove ${b?.name ?? c}`}
                  onClick={() => toggle(c)}
                  className="grid size-6 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
                >
                  <X className="size-3.5" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {multi && (
        <p className="mt-2 text-[13px] text-muted-foreground">
          Several brands: the project goes under {multi.code} · Multi-Brand, with its own number and
          Drive folder.
        </p>
      )}
      {open && (
        <motion.ul
          id={listId}
          role="listbox"
          aria-multiselectable="true"
          initial={{ opacity: 0, y: -4, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.15 }}
          className="absolute z-20 mt-2 max-h-72 w-full overflow-auto rounded-2xl border border-border bg-popover p-1.5 shadow-(--shadow-float)"
        >
          {options.length === 0 && (
            <li className="px-3 py-2.5 text-[15px] text-muted-foreground">
              No brand matches. An admin can add it.
            </li>
          )}
          {options.map(({ brand: b, via }, i) => {
            const on = codes.includes(b.code);
            return (
              <li
                key={b.code}
                id={`${listId}-${b.code}`}
                role="option"
                aria-selected={on}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => toggle(b.code)}
                onMouseEnter={() => setActive(i)}
                className={cn(
                  'flex cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-[15px]',
                  i === active && 'bg-muted',
                )}
              >
                <span>
                  <span className="mr-2 text-muted-foreground tabular-nums">{b.code}</span>
                  {b.name}
                  {b.short && <span className="ml-2 text-xs text-muted-foreground">{b.short}</span>}
                  {via && (
                    <span className="ml-2 text-[13px] text-muted-foreground">· also “{via}”</span>
                  )}
                </span>
                {on && <Check className="size-4 shrink-0 text-primary" />}
              </li>
            );
          })}
        </motion.ul>
      )}
    </div>
  );
}

/** Searchable approvers list (combobox). Stores the approver's email. */
function ApproverPicker({ id, field, value, onChange, invalid }: ControlProps) {
  const listId = useId();
  const approvers = use(ApproversContext);
  const email = typeof value === 'string' ? value : '';
  const selected = email ? findApprover(approvers, email) : undefined;
  // Someone not on the People list, added by name and email ("Name <email>").
  const typed = !selected ? involvedPerson(email) : null;
  const [adding, setAdding] = useState<{ name: string; email: string } | null>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const wrap = useRef<HTMLDivElement>(null);

  const options = useMemo(() => searchApprovers(approvers, query), [approvers, query]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  const pick = (e: string) => {
    onChange(e);
    setQuery('');
    setOpen(false);
  };

  // An old answer typed by hand, or someone since removed, still shows until it is replaced.
  const shown = selected
    ? approverLabel(selected)
    : typed
      ? `${typed.name ? `${typed.name} · ` : ''}${typed.email} (not on the list)`
      : email;

  if (adding) {
    const ok = adding.name.trim() && isEmail(adding.email);
    const save = () => {
      if (!ok) return;
      onChange(personValue(adding.name, adding.email));
      setAdding(null);
    };
    return (
      <div className="space-y-2 rounded-2xl border border-border p-3">
        <input
          id={id}
          autoFocus
          value={adding.name}
          onChange={(e) => setAdding({ ...adding, name: e.target.value })}
          placeholder="Name"
          aria-label="Name of the person involved"
          className={cn(inputBase, 'h-11')}
        />
        <input
          type="email"
          value={adding.email}
          onChange={(e) => setAdding({ ...adding, email: e.target.value })}
          onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), save())}
          placeholder="Email, so they can be reached"
          aria-label="Email of the person involved"
          className={cn(inputBase, 'h-11')}
        />
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setAdding(null)}
            className="h-9 rounded-full px-4 text-[14px] text-muted-foreground hover:text-foreground"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!ok}
            onClick={save}
            className="h-9 rounded-full bg-primary px-4 text-[14px] text-primary-foreground transition-opacity disabled:opacity-40"
          >
            Add
          </button>
        </div>
      </div>
    );
  }

  return (
    <div ref={wrap} className="relative">
      <input
        id={id}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && options[active] ? `${listId}-${active}` : undefined}
        aria-invalid={invalid || (!!email && !selected?.active && !typed) || undefined}
        value={open ? query : shown}
        placeholder={field.placeholder}
        onFocus={() => {
          setOpen(true);
          setActive(0);
        }}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
          setActive(0);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setOpen(true);
            setActive((a) => Math.min(a + 1, options.length - 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActive((a) => Math.max(a - 1, 0));
          } else if (e.key === 'Enter' && open && options[active]) {
            e.preventDefault();
            pick(options[active].email);
          } else if (e.key === 'Escape') {
            setOpen(false);
          }
        }}
        className={cn(inputBase, 'h-12 pr-10')}
      />
      <ChevronsUpDown className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
      {!open && email && !selected?.active && !typed && (
        <p className="mt-1.5 text-[13px] text-destructive">
          Not on the People list. Pick someone, or add them with their email.
        </p>
      )}
      {open && (
        <motion.ul
          id={listId}
          role="listbox"
          initial={{ opacity: 0, y: -4, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.15 }}
          className="absolute z-20 mt-2 max-h-72 w-full overflow-auto rounded-2xl border border-border bg-popover p-1.5 shadow-(--shadow-float)"
        >
          {options.length === 0 && (
            <li className="px-3 py-2.5 text-[15px] text-muted-foreground">Nobody matches.</li>
          )}
          {options.map((a, i) => (
            <li
              key={a.email}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={a.email === selected?.email}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(a.email)}
              onMouseEnter={() => setActive(i)}
              className={cn(
                'flex cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-[15px]',
                i === active && 'bg-muted',
              )}
            >
              <span className="min-w-0">
                <span className="block truncate">
                  {a.name}
                  {a.title && (
                    <span className="ml-2 text-[13px] text-muted-foreground">{a.title}</span>
                  )}
                </span>
                <span className="block truncate text-[13px] text-muted-foreground">{a.email}</span>
              </span>
              {a.email === selected?.email && <Check className="size-4 shrink-0 text-primary" />}
            </li>
          ))}
          <li
            role="option"
            aria-selected={false}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setOpen(false);
              setAdding({
                name: isEmail(query) ? '' : query.trim(),
                email: isEmail(query) ? query.trim() : '',
              });
            }}
            className="mt-1 flex cursor-pointer items-center gap-2 rounded-xl border-t border-border px-3 py-2.5 text-[15px] text-primary hover:bg-muted"
          >
            <Plus className="size-4 shrink-0" />
            {query.trim() ? `Add “${query.trim()}” with their email` : 'Someone not on the list'}
          </li>
        </motion.ul>
      )}
    </div>
  );
}

/** Several people from the approvers list: chips for the picked ones, search to add more. */
function PeoplePicker({ id, field, value, onChange, invalid }: ControlProps) {
  const listId = useId();
  const approvers = use(ApproversContext);
  const emails = useMemo(() => [value ?? []].flat().filter(Boolean), [value]);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const wrap = useRef<HTMLDivElement>(null);

  const options = useMemo(() => searchApprovers(approvers, query), [approvers, query]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  // The list stays open so several people can be picked in a row.
  const toggle = (email: string) => {
    onChange(emails.includes(email) ? emails.filter((e) => e !== email) : [...emails, email]);
    setQuery('');
  };

  return (
    <div ref={wrap} className="relative">
      {emails.length > 0 && (
        <ul className="mb-2 flex flex-wrap gap-1.5">
          {emails.map((email) => {
            const person = findApprover(approvers, email);
            return (
              <li
                key={email}
                className={cn(
                  'flex items-center gap-1 rounded-full bg-muted py-1 pr-1 pl-3 text-[14px]',
                  !person?.active && 'text-destructive',
                )}
              >
                <span className="max-w-48 truncate">{person?.name ?? email}</span>
                <button
                  type="button"
                  aria-label={`Remove ${person?.name ?? email}`}
                  onClick={() => toggle(email)}
                  className="grid size-6 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
                >
                  <X className="size-3.5" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <input
        id={id}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && options[active] ? `${listId}-${active}` : undefined}
        aria-invalid={invalid || undefined}
        value={query}
        placeholder={emails.length ? 'Add another person' : field.placeholder}
        onFocus={() => {
          setOpen(true);
          setActive(0);
        }}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
          setActive(0);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setOpen(true);
            setActive((a) => Math.min(a + 1, options.length - 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActive((a) => Math.max(a - 1, 0));
          } else if (e.key === 'Enter' && open && options[active]) {
            e.preventDefault();
            toggle(options[active].email);
          } else if (e.key === 'Backspace' && !query && emails.length) {
            toggle(emails.at(-1)!);
          } else if (e.key === 'Escape') {
            setOpen(false);
          }
        }}
        className={cn(inputBase, 'h-12 pr-10')}
      />
      <ChevronsUpDown className="pointer-events-none absolute right-3.5 bottom-4 size-4 text-muted-foreground" />
      {open && (
        <motion.ul
          id={listId}
          role="listbox"
          aria-multiselectable
          initial={{ opacity: 0, y: -4, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.15 }}
          className="absolute z-20 mt-2 max-h-72 w-full overflow-auto rounded-2xl border border-border bg-popover p-1.5 shadow-(--shadow-float)"
        >
          {options.length === 0 && (
            <li className="px-3 py-2.5 text-[15px] text-muted-foreground">
              {approvers.some((a) => a.active)
                ? 'Nobody matches. People are added on the People page.'
                : 'No people yet. Add them on the People page.'}
            </li>
          )}
          {options.map((a, i) => (
            <li
              key={a.email}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={emails.includes(a.email)}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => toggle(a.email)}
              onMouseEnter={() => setActive(i)}
              className={cn(
                'flex cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-[15px]',
                i === active && 'bg-muted',
              )}
            >
              <span className="min-w-0">
                <span className="block truncate">
                  {a.name}
                  {a.title && (
                    <span className="ml-2 text-[13px] text-muted-foreground">{a.title}</span>
                  )}
                </span>
                <span className="block truncate text-[13px] text-muted-foreground">{a.email}</span>
              </span>
              {emails.includes(a.email) && <Check className="size-4 shrink-0 text-primary" />}
            </li>
          ))}
        </motion.ul>
      )}
    </div>
  );
}

/** Uploads selected files to the private Drive staging folder for this request. */
function FilePicker({
  id,
  field,
  value,
  onChange,
  requestId,
  uploadUrl,
  uploads = [],
  onUploadsChange,
}: ControlProps) {
  const names = Array.isArray(value) ? value : [];
  const [over, setOver] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const add = async (files: FileList | null) => {
    if (!files) return;
    setUploadError('');
    setUploading(true);
    try {
      const added: UploadedFileRef[] = [];
      for (const file of Array.from(files)) {
        if (uploads.some((upload) => upload.fieldId === field.id && upload.name === file.name))
          continue;
        const body = new FormData();
        body.set('file', file);
        body.set('fieldId', field.id);
        const response = await fetch(uploadUrl ?? `/api/requests/${requestId}/uploads`, {
          method: 'POST',
          body,
        });
        const result = (await response.json()) as { upload?: UploadedFileRef; error?: string };
        if (!response.ok || !result.upload)
          throw new Error(result.error ?? `Could not upload ${file.name}`);
        added.push(result.upload);
      }
      onUploadsChange?.([...uploads, ...added]);
      onChange([
        ...names,
        ...added.map((file) => file.name).filter((name) => !names.includes(name)),
      ]);
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : 'Upload failed. Try again.');
    } finally {
      setUploading(false);
    }
  };
  return (
    <div className="space-y-2">
      <label
        htmlFor={id}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          // One batch at a time: a drop while uploading would race the list it updates.
          if (!uploading) void add(e.dataTransfer.files);
        }}
        className={cn(
          'flex cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border border-dashed px-4 py-6 text-center transition-colors',
          over ? 'border-primary bg-accent' : 'border-input hover:bg-muted/60',
        )}
      >
        {uploading ? (
          <Loader2 className="size-5 animate-spin text-muted-foreground" aria-hidden />
        ) : (
          <Upload className="size-5 text-muted-foreground" aria-hidden />
        )}
        <span className="text-[15px] font-medium">{uploading ? 'Uploading…' : 'Choose files'}</span>
        <span className="text-sm text-muted-foreground">{field.hint ?? 'or drop them here'}</span>
        <input
          id={id}
          type="file"
          multiple
          disabled={uploading}
          className="sr-only"
          onChange={(e) => void add(e.target.files)}
        />
      </label>
      {uploadError && (
        <p role="alert" className="text-sm text-destructive">
          {uploadError}
        </p>
      )}
      {names.length > 0 && (
        <ul className="space-y-1.5">
          {names.map((n) => (
            <li key={n} className="flex items-center gap-2 rounded-xl bg-muted px-3 py-2 text-sm">
              <FileText className="size-4 text-muted-foreground" aria-hidden />
              <span className="flex-1 truncate">{n}</span>
              <button
                type="button"
                onClick={() => {
                  onChange(names.filter((x, index) => index !== names.indexOf(n)));
                  onUploadsChange?.(
                    uploads.filter((upload) => !(upload.fieldId === field.id && upload.name === n)),
                  );
                }}
                className="rounded-full p-1 text-muted-foreground hover:bg-background hover:text-foreground"
                aria-label={`Remove ${n}`}
              >
                <X className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
