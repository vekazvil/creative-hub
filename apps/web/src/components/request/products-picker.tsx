'use client';

import {
  findSkuLine,
  matchSkuBrands,
  productLines,
  searchSkus,
  skuBrands,
  skuLine,
  type SkuProduct,
} from '@creative-hub/core';
import { Check, Package, Plus, Search, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { createContext, use, useId, useMemo, useRef, useState } from 'react';

import { cn } from '@/lib/utils';

import type { ControlProps } from './field-controls';

export interface SkuCatalog {
  products: readonly SkuProduct[];
  /** Names of the request's brand and co-brands (with their other names), to preselect brands. */
  requestBrands: readonly string[];
  /** Multi-Brand was picked: every Brandfolder brand is listed. */
  everyBrand?: boolean;
}

/** Brandfolder products and the request's brands, provided by the form. */
export const SkuCatalogContext = createContext<SkuCatalog>({ products: [], requestBrands: [] });

/** Rows drawn at a time; search always runs over every product of the picked brands. */
const PAGE = 40;

const keyOf = (p: Pick<SkuProduct, 'brand' | 'sku'>) => `${p.brand}\u0000${p.sku}`;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/**
 * "Products and SKUs": the products of the brands picked in the Brand field (several), by SKU
 * number or name, listed under their brand. Products not in Brandfolder yet
 * are added as free text. Stored one per line.
 */
export function ProductsPicker({ id, field, value, onChange, invalid }: ControlProps) {
  const { products, requestBrands, everyBrand } = use(SkuCatalogContext);
  const lines = useMemo(() => productLines(value), [value]);
  const allBrands = useMemo(() => skuBrands(products), [products]);

  // The Brand field above decides whose products are listed; Brandfolder names are matched to it.
  const brands = useMemo(() => {
    const names = allBrands.map((b) => b.brand);
    if (!everyBrand) return matchSkuBrands(requestBrands, names);
    // Multi-Brand: the picked brands first, then every other one, most products first.
    const first = matchSkuBrands(requestBrands, names);
    return [...first, ...names.filter((n) => !first.includes(n))];
  }, [requestBrands, allBrands, everyBrand]);

  const [query, setQueryRaw] = useState('');
  const listId = useId();
  const listRef = useRef<HTMLUListElement>(null);

  // A new search or brand choice starts the list again at the top.
  const listKey = `${query}\u0000${brands.join('\u0000')}`;
  const [paging, setPaging] = useState<{
    key: string;
    shown: Record<string, number>;
    active: number;
  }>({ key: listKey, shown: {}, active: -1 });
  const shown = paging.key === listKey ? paging.shown : {};
  const active = paging.key === listKey ? paging.active : -1;
  const showMore = (brand: string) =>
    setPaging({
      key: listKey,
      shown: { ...shown, [brand]: (shown[brand] ?? PAGE) + PAGE },
      active,
    });
  const setActive = (i: number) => setPaging({ key: listKey, shown, active: i });
  // The brand in view, for the rail; null means the first one.
  const [inView, setInView] = useState<string | null>(null);
  const toTop = () => {
    listRef.current?.scrollTo({ top: 0 });
    setInView(null);
  };
  const setQuery = (q: string) => {
    setQueryRaw(q);
    toTop();
  };

  // Only the picked brands' products, grouped by brand in the order they were picked.
  const results = useMemo(() => {
    if (!brands.length) return [];
    const hits = searchSkus(products, query, brands, Number.POSITIVE_INFINITY);
    const order = new Map(brands.map((b, i) => [b, i]));
    return hits
      .map((p, i) => ({ p, i }))
      .sort((a, b) => order.get(a.p.brand)! - order.get(b.p.brand)! || a.i - b.i)
      .map((x) => x.p);
  }, [products, query, brands]);
  const perBrand = useMemo(() => {
    const m = new Map<string, SkuProduct[]>();
    for (const p of results) m.set(p.brand, [...(m.get(p.brand) ?? []), p]);
    return m;
  }, [results]);
  // Each brand is paged on its own, so every brand is in the list and the rail can jump to it.
  const groups = [...perBrand].map(([brand, all]) => ({
    brand,
    all,
    rows: all.slice(0, shown[brand] ?? PAGE),
  }));
  const visible = groups.flatMap((g) => g.rows);

  const picked = useMemo(() => {
    const set = new Set<string>();
    for (const l of lines) {
      const p = findSkuLine(products, l);
      if (p) set.add(keyOf(p));
    }
    return set;
  }, [lines, products]);

  const write = (next: string[]) => onChange([...new Set(next)].join('\n'));
  const toggle = (p: SkuProduct) =>
    picked.has(keyOf(p))
      ? write(lines.filter((l) => findSkuLine(products, l) !== p))
      : write([...lines, skuLine(p)]);
  const removeLine = (line: string) => write(lines.filter((l) => l !== line));
  const typed = query.trim();
  const canAddTyped =
    typed.length > 1 && !lines.some((l) => l.toLowerCase() === typed.toLowerCase());
  const addTyped = () => {
    if (!canAddTyped) return;
    write([...lines, typed]);
    setQuery('');
  };
  const setBrandPicked = (brand: string, on: boolean) => {
    const of = perBrand.get(brand) ?? [];
    if (on) write([...lines, ...of.filter((p) => !picked.has(keyOf(p))).map(skuLine)]);
    else {
      const drop = new Set(of.map(keyOf));
      write(
        lines.filter((l) => {
          const p = findSkuLine(products, l);
          return !p || !drop.has(keyOf(p));
        }),
      );
    }
  };

  // Picked products under their brand; free text under "New products".
  const pickedGroups = useMemo(() => {
    const groups = new Map<string, { line: string; product?: SkuProduct }[]>();
    for (const line of lines) {
      const product = findSkuLine(products, line);
      const g = product?.brand ?? '';
      groups.set(g, [...(groups.get(g) ?? []), { line, product }]);
    }
    return [...groups].sort(([a], [b]) => (a === '' ? 1 : b === '' ? -1 : 0));
  }, [lines, products]);

  const groupEl = (brand: string) =>
    [...(listRef.current?.querySelectorAll<HTMLElement>('[data-group]') ?? [])].find(
      (el) => el.dataset.group === brand,
    );
  const jumpTo = (brand: string) => {
    const el = groupEl(brand);
    if (!el || !listRef.current) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    listRef.current.scrollTo({ top: el.offsetTop, behavior: reduce ? 'auto' : 'smooth' });
    setInView(brand);
  };
  const onListScroll = () => {
    const list = listRef.current;
    if (!list) return;
    let current: string | null = null;
    for (const el of list.querySelectorAll<HTMLElement>('[data-group]'))
      if (el.offsetTop <= list.scrollTop + 8) current = el.dataset.group ?? null;
    // At the very bottom, the last brand counts even when its header can't reach the top.
    if (list.scrollTop + list.clientHeight >= list.scrollHeight - 2)
      current = groups.at(-1)?.brand ?? current;
    if (current !== inView) setInView(current);
  };
  const currentBrand = inView && perBrand.has(inView) ? inView : groups[0]?.brand;
  const pickedIn = (brand: string) =>
    (perBrand.get(brand) ?? []).filter((p) => picked.has(keyOf(p))).length;
  const showRail = groups.length > 1;

  const scrollTo = (i: number) =>
    listRef.current
      ?.querySelector<HTMLElement>(`[data-row="${i}"]`)
      ?.scrollIntoView({ block: 'nearest' });

  // Brandfolder has products for the picked brands; else products are typed in.
  const hasCatalog = brands.length > 0;
  const showList = allBrands.length === 0 || requestBrands.length > 0;

  return (
    <div className="space-y-4">
      <div>
        {!showList ? (
          <div
            className={cn(
              'rounded-2xl border border-dashed px-4 py-6 text-center text-[14px] text-muted-foreground',
              invalid ? 'border-destructive' : 'border-input',
            )}
          >
            Pick the brand above to see its products from Brandfolder.
          </div>
        ) : (
          <div
            className={cn(
              'overflow-hidden rounded-2xl border bg-background transition-[border-color,box-shadow] duration-200 ease-(--ease-apple) focus-within:border-primary focus-within:ring-4 focus-within:ring-primary/15',
              invalid ? 'border-destructive' : 'border-input',
            )}
          >
            <div className="relative border-b border-border">
              <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground" />
              <input
                id={id}
                role="combobox"
                aria-expanded
                aria-controls={listId}
                aria-autocomplete="list"
                aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
                aria-invalid={invalid || undefined}
                value={query}
                placeholder={
                  hasCatalog
                    ? `${field.placeholder ?? 'Search'} in ${
                        brands.length === 1 ? brands[0] : plural(brands.length, 'brand')
                      }`
                    : 'Type a product and press Enter'
                }
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    const i = Math.min(active + 1, visible.length - 1);
                    setActive(i);
                    scrollTo(i);
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    const i = Math.max(active - 1, 0);
                    setActive(i);
                    scrollTo(i);
                  } else if (e.key === 'Enter') {
                    e.preventDefault();
                    if (active >= 0 && visible[active]) toggle(visible[active]);
                    else if (results.length === 1) toggle(results[0]!);
                    else addTyped();
                  } else if (e.key === 'Escape') {
                    setQuery('');
                  }
                }}
                className="h-12 w-full bg-transparent pr-10 pl-11 text-[16px] outline-none placeholder:text-muted-foreground/70"
              />
              {query && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setQuery('')}
                  className="absolute top-1/2 right-2 grid size-8 -translate-y-1/2 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <X className="size-4" />
                </button>
              )}
            </div>

            {showRail && (
              <div
                role="tablist"
                aria-label="Go to brand"
                className="flex gap-1.5 overflow-x-auto border-b border-border px-3 py-2 sm:hidden"
              >
                {groups.map((g) => (
                  <RailButton
                    key={g.brand}
                    brand={g.brand}
                    count={g.all.length}
                    pickedCount={pickedIn(g.brand)}
                    current={g.brand === currentBrand}
                    onClick={() => jumpTo(g.brand)}
                    compact
                  />
                ))}
              </div>
            )}
            <div className="flex">
              {showRail && (
                <nav
                  aria-label="Go to brand"
                  className="hidden max-h-96 w-52 shrink-0 space-y-0.5 overflow-y-auto border-r border-border p-1.5 sm:block"
                >
                  {groups.map((g) => (
                    <RailButton
                      key={g.brand}
                      brand={g.brand}
                      count={g.all.length}
                      pickedCount={pickedIn(g.brand)}
                      current={g.brand === currentBrand}
                      onClick={() => jumpTo(g.brand)}
                    />
                  ))}
                </nav>
              )}
              <ul
                ref={listRef}
                id={listId}
                role="listbox"
                aria-multiselectable
                aria-label="Products"
                onScroll={showRail ? onListScroll : undefined}
                className="relative max-h-96 min-w-0 flex-1 overflow-y-auto overscroll-contain px-1.5 pb-1.5"
              >
                {groups.map((g) => {
                  const allOn = g.all.every((x) => picked.has(keyOf(x)));
                  const offset = visible.indexOf(g.rows[0]!);
                  const left = g.all.length - g.rows.length;
                  return (
                    <li key={g.brand} role="group" aria-label={g.brand} data-group={g.brand}>
                      <div className="sticky top-0 z-10 -mx-1.5 flex items-center justify-between gap-3 border-b border-border/60 bg-background/95 px-4 pt-3 pb-2 backdrop-blur">
                        <span className="min-w-0 truncate text-[12px] font-semibold tracking-wide text-foreground uppercase">
                          {g.brand}
                          <span className="ml-2 font-normal tracking-normal text-muted-foreground normal-case">
                            {plural(g.all.length, 'product')}
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => setBrandPicked(g.brand, !allOn)}
                          className="shrink-0 text-[13px] font-medium text-primary hover:underline"
                        >
                          {allOn ? 'Unselect all' : `Select all ${g.all.length}`}
                        </button>
                      </div>
                      <ul role="none">
                        {g.rows.map((p, j) => {
                          const i = offset + j;
                          const on = picked.has(keyOf(p));
                          return (
                            <li
                              key={keyOf(p)}
                              id={`${listId}-${i}`}
                              data-row={i}
                              role="option"
                              aria-selected={on}
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={() => {
                                setActive(i);
                                toggle(p);
                              }}
                              className={cn(
                                'mt-1 flex cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 transition-colors',
                                i === active ? 'bg-muted' : 'hover:bg-muted/60',
                              )}
                            >
                              <span
                                className={cn(
                                  'grid size-5 shrink-0 place-items-center rounded-md border transition-colors',
                                  on
                                    ? 'border-primary bg-primary text-primary-foreground'
                                    : 'border-input',
                                )}
                              >
                                {on && <Check className="size-3.5" strokeWidth={3} />}
                              </span>
                              <Thumb product={p} />
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-[15px]">{p.name}</span>
                                <span className="block text-[13px] text-muted-foreground tabular-nums">
                                  SKU {p.sku}
                                </span>
                              </span>
                            </li>
                          );
                        })}
                        {left > 0 && (
                          <li role="none">
                            <button
                              type="button"
                              onClick={() => showMore(g.brand)}
                              className="mt-1 w-full rounded-xl px-3 py-2.5 text-[14px] font-medium text-primary hover:bg-muted/60"
                            >
                              Show {Math.min(PAGE, left)} more in {g.brand} · {left} left
                            </button>
                          </li>
                        )}
                      </ul>
                    </li>
                  );
                })}
                {canAddTyped && (
                  <li role="presentation">
                    <button
                      type="button"
                      onClick={addTyped}
                      className="mt-1 flex w-full items-center gap-3 rounded-xl px-2.5 py-2.5 text-left text-[15px] hover:bg-muted/60"
                    >
                      <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground">
                        <Plus className="size-4" />
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate">Add “{typed}”</span>
                        <span className="block text-[13px] text-muted-foreground">
                          A new product, not in Brandfolder yet
                        </span>
                      </span>
                    </button>
                  </li>
                )}
                {!visible.length && !canAddTyped && (
                  <li
                    role="presentation"
                    className="px-3 py-6 text-center text-[14px] text-muted-foreground"
                  >
                    {hasCatalog
                      ? 'No product matches. Try another SKU or name.'
                      : allBrands.length
                        ? 'Nothing in Brandfolder for this brand yet. Type each product and press Enter.'
                        : 'Type each product and press Enter.'}
                  </li>
                )}
              </ul>
            </div>
          </div>
        )}
      </div>

      <AnimatePresence initial={false}>
        {lines.length > 0 && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2 }}
            className="rounded-2xl bg-muted/50 p-3"
          >
            <div className="mb-2 flex items-center justify-between px-1 text-[13px] text-muted-foreground">
              <span className="font-medium text-foreground">
                {plural(lines.length, 'product')} selected
              </span>
              <button
                type="button"
                onClick={() => write([])}
                className="hover:text-foreground hover:underline"
              >
                Clear all
              </button>
            </div>
            <div className="space-y-2.5">
              {pickedGroups.map(([brand, items]) => (
                <div key={brand || 'new'}>
                  <div className="mb-1 px-1 text-[12px] font-semibold tracking-wide text-muted-foreground uppercase">
                    {brand || 'New products'}
                  </div>
                  <ul className="flex flex-wrap gap-1.5">
                    {items.map(({ line, product: p }) => (
                      <motion.li
                        key={line}
                        layout
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="flex max-w-full items-center gap-1.5 rounded-full bg-background py-1 pr-1 pl-3 text-[14px] ring-1 ring-border"
                      >
                        {p && <span className="text-muted-foreground tabular-nums">{p.sku}</span>}
                        <span className="max-w-64 truncate">{p?.name ?? line}</span>
                        <button
                          type="button"
                          aria-label={`Remove ${p?.name ?? line}`}
                          onClick={() => removeLine(line)}
                          className="grid size-6 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                        >
                          <X className="size-3.5" />
                        </button>
                      </motion.li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function RailButton({
  brand,
  count,
  pickedCount,
  current,
  onClick,
  compact,
}: {
  brand: string;
  count: number;
  pickedCount: number;
  current: boolean;
  onClick: () => void;
  compact?: boolean;
}) {
  return (
    <button
      type="button"
      role={compact ? 'tab' : undefined}
      aria-selected={compact ? current : undefined}
      aria-current={!compact && current ? 'true' : undefined}
      onClick={onClick}
      className={cn(
        'flex items-center gap-2 text-left text-[14px] transition-colors',
        compact ? 'h-8 shrink-0 rounded-full border px-3' : 'w-full rounded-lg px-2.5 py-2',
        current
          ? compact
            ? 'border-primary/40 bg-accent text-accent-foreground'
            : 'bg-accent font-medium text-accent-foreground'
          : compact
            ? 'border-input text-muted-foreground hover:text-foreground'
            : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
      )}
    >
      <span className={cn('truncate', !compact && 'flex-1')}>{brand}</span>
      {pickedCount > 0 ? (
        <span className="grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-primary px-1.5 text-[11px] font-semibold text-primary-foreground tabular-nums">
          {pickedCount}
        </span>
      ) : (
        <span className="shrink-0 text-[12px] tabular-nums opacity-70">{count}</span>
      )}
    </button>
  );
}

function Thumb({ product }: { product: SkuProduct }) {
  const [failed, setFailed] = useState(false);
  if (!product.thumbnailUrl || failed)
    return (
      <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
        <Package className="size-4" />
      </span>
    );
  return (
    // eslint-disable-next-line @next/next/no-img-element -- Brandfolder thumbnails, small and many
    <img
      src={product.thumbnailUrl}
      alt=""
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      className="size-10 shrink-0 rounded-lg bg-white object-contain ring-1 ring-border"
    />
  );
}
