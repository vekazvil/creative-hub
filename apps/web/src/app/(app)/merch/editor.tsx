'use client';

import {
  MERCH_OTHER,
  MERCH_SPEC_LABELS,
  type MerchGroup,
  type MerchSpec,
} from '@creative-hub/core';
import { Loader2, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

import { resetMerchItems, saveMerchItems } from './actions';

interface Row {
  key: number;
  name: string;
  /** As typed, separated by commas; split when saving. */
  methods: string;
  spec: MerchSpec | '';
}
interface Group {
  key: number;
  label: string;
  items: Row[];
}

let nextKey = 1;
const key = () => nextKey++;

/** "Other item" is always on the form; it is not edited here. */
const toRows = (groups: MerchGroup[]): Group[] =>
  groups
    .map((g) => ({
      key: key(),
      label: g.label,
      items: g.items
        .filter((i) => i.name !== MERCH_OTHER)
        .map((i) => ({
          key: key(),
          name: i.name,
          methods: i.methods.join(', '),
          spec: (i.spec ?? '') as MerchSpec | '',
        })),
    }))
    .filter((g) => g.items.length);

const toCatalog = (groups: Group[]): MerchGroup[] =>
  groups
    .map((g) => ({
      label: g.label.trim(),
      items: g.items
        .filter((i) => i.name.trim())
        .map((i) => ({
          name: i.name.trim(),
          methods: [
            ...new Set(
              i.methods
                .split(/[,;\n]/)
                .map((m) => m.trim())
                .filter(Boolean),
            ),
          ],
          ...(i.spec && { spec: i.spec }),
        })),
    }))
    .filter((g) => g.label && g.items.length);

/**
 * The merch list, edited in place: groups, their items, the print methods of each item (typed,
 * separated by commas) and which size question the item asks. Saved as a whole.
 */
export function MerchEditor({ initial }: { initial: MerchGroup[] }) {
  const [groups, setGroups] = useState<Group[]>(() => toRows(initial));
  const [dirty, setDirty] = useState(false);
  const [saving, startSaving] = useTransition();
  const [resetting, startReset] = useTransition();

  const change = (fn: (g: Group[]) => Group[]) => {
    setGroups(fn);
    setDirty(true);
  };
  const setItem = (gk: number, ik: number, patch: Partial<Row>) =>
    change((gs) =>
      gs.map((g) =>
        g.key === gk
          ? { ...g, items: g.items.map((i) => (i.key === ik ? { ...i, ...patch } : i)) }
          : g,
      ),
    );

  function save() {
    startSaving(async () => {
      const res = await saveMerchItems(toCatalog(groups));
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setDirty(false);
      toast.success('Merch list saved.');
    });
  }

  function reset() {
    if (!window.confirm('Go back to the original list? Your changes to the list are replaced.'))
      return;
    startReset(async () => {
      await resetMerchItems();
      window.location.reload();
    });
  }

  return (
    <div className="mt-8 space-y-6">
      {groups.map((group) => (
        <section key={group.key} className="rounded-3xl bg-card p-5 shadow-(--shadow-card) sm:p-6">
          <div className="flex items-center gap-3">
            <Input
              aria-label="Group name"
              value={group.label}
              onChange={(e) =>
                change((gs) =>
                  gs.map((g) => (g.key === group.key ? { ...g, label: e.target.value } : g)),
                )
              }
              placeholder="Group, e.g. Apparel"
              className="h-11 max-w-xs text-[17px] font-semibold"
            />
            {group.items.length === 0 && (
              <button
                type="button"
                onClick={() => change((gs) => gs.filter((g) => g.key !== group.key))}
                className="text-[14px] text-muted-foreground hover:text-destructive"
              >
                Remove group
              </button>
            )}
          </div>

          <div className="mt-4 hidden grid-cols-[minmax(0,1fr)_minmax(0,2fr)_170px_40px] gap-3 px-1 text-[13px] font-medium text-muted-foreground sm:grid">
            <span>Item</span>
            <span>Print methods, separated by commas</span>
            <span>Size question</span>
            <span />
          </div>
          <ul className="mt-2 space-y-2">
            {group.items.map((item) => (
              <li
                key={item.key}
                className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_170px_40px] sm:gap-3"
              >
                <Input
                  aria-label="Item name"
                  value={item.name}
                  onChange={(e) =>
                    setItem(group.key, item.key, { name: e.target.value.replace(/\|/g, '/') })
                  }
                  placeholder="Item, e.g. Tote bag"
                  className="h-10"
                />
                <Input
                  aria-label={`Print methods for ${item.name || 'the item'}`}
                  value={item.methods}
                  onChange={(e) => setItem(group.key, item.key, { methods: e.target.value })}
                  placeholder="e.g. Screen print, Embroidery"
                  className="h-10"
                />
                <select
                  aria-label={`Size question for ${item.name || 'the item'}`}
                  value={item.spec}
                  onChange={(e) =>
                    setItem(group.key, item.key, { spec: e.target.value as MerchSpec | '' })
                  }
                  className="h-10 rounded-xl border border-input bg-background px-3 text-[15px] outline-none focus-visible:border-primary focus-visible:ring-4 focus-visible:ring-primary/15"
                >
                  <option value="">Material only</option>
                  {(Object.keys(MERCH_SPEC_LABELS) as MerchSpec[]).map((s) => (
                    <option key={s} value={s}>
                      {MERCH_SPEC_LABELS[s]}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  aria-label={`Remove ${item.name || 'item'}`}
                  onClick={() =>
                    change((gs) =>
                      gs.map((g) =>
                        g.key === group.key
                          ? { ...g, items: g.items.filter((i) => i.key !== item.key) }
                          : g,
                      ),
                    )
                  }
                  className="flex size-10 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-destructive"
                >
                  <Trash2 className="size-4" />
                </button>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() =>
              change((gs) =>
                gs.map((g) =>
                  g.key === group.key
                    ? { ...g, items: [...g.items, { key: key(), name: '', methods: '', spec: '' }] }
                    : g,
                ),
              )
            }
            className="mt-3 inline-flex items-center gap-1.5 text-[15px] font-medium text-primary hover:underline"
          >
            <Plus className="size-4" /> Add an item
          </button>
        </section>
      ))}

      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant="secondary"
          onClick={() =>
            change((gs) => [
              ...gs,
              {
                key: key(),
                label: '',
                items: [{ key: key(), name: '', methods: '', spec: '' }],
              },
            ])
          }
        >
          <Plus aria-hidden /> Add a group
        </Button>
        <button
          type="button"
          onClick={reset}
          disabled={saving || resetting}
          aria-busy={resetting || undefined}
          className="inline-flex items-center gap-1.5 text-[14px] text-muted-foreground hover:text-foreground"
        >
          {resetting ? (
            <Loader2 className="size-4 animate-spin" aria-hidden />
          ) : (
            <RotateCcw className="size-4" />
          )}{' '}
          Original list
        </button>
        <div className="ml-auto flex items-center gap-3">
          {dirty && <span className="text-[14px] text-muted-foreground">Not saved yet</span>}
          <Button onClick={save} loading={saving} disabled={!dirty || resetting}>
            {saving ? 'Saving…' : 'Save list'}
          </Button>
        </div>
      </div>
      <p className="text-[14px] text-muted-foreground">
        “{MERCH_OTHER}” is always on the form, for something that is not on this list. Every item is
        also asked for its material. The number of ink colors is asked for Screen print and Pad
        print.
      </p>
    </div>
  );
}
