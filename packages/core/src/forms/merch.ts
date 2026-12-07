/*
 * Merch and promo items: the item list, the print methods each item allows and what "size and
 * qualities" means for it. From Ana's V3 review (Dec 2026); the print methods are her starting
 * point and still to be confirmed with the vendors.
 */

import { z } from 'zod';

export type MerchSpec = 'sizes' | 'capacity' | 'dimensions';

export interface MerchGroup {
  label: string;
  items: { name: string; methods: string[]; spec?: MerchSpec }[];
}

const GARMENT = ['Screen print', 'Embroidery', 'Direct to garment', 'Heat transfer'];
const HEADWEAR = ['Embroidery', 'Woven patch', 'Screen print'];
const DRINKWARE = ['Screen print', 'Pad print', 'Laser engraving', 'Full wrap sublimation'];
const BAGS = ['Screen print', 'Embroidery'];
const SMALL = ['Pad print', 'Laser engraving', 'Digital print'];

/** The Merch form's item question (its id predates the list, when it was free text). */
export const MERCH_ITEMS_FIELD = 'item_and_colours';

/** Picked when the item is not on the list; described in "Other". */
export const MERCH_OTHER = 'Other item';

export const MERCH_GROUPS: MerchGroup[] = [
  {
    label: 'Apparel',
    items: [
      { name: 'T-shirt', methods: GARMENT, spec: 'sizes' },
      { name: 'Polo', methods: GARMENT, spec: 'sizes' },
      { name: 'Hoodie', methods: GARMENT, spec: 'sizes' },
      { name: 'Jacket', methods: GARMENT, spec: 'sizes' },
      { name: 'Cap', methods: HEADWEAR, spec: 'sizes' },
      { name: 'Beanie', methods: HEADWEAR, spec: 'sizes' },
      { name: 'Apron', methods: GARMENT, spec: 'dimensions' },
      { name: 'Bandana', methods: GARMENT, spec: 'dimensions' },
    ],
  },
  {
    label: 'Bags',
    items: [
      { name: 'Tote bag', methods: BAGS, spec: 'dimensions' },
      { name: 'Backpack', methods: BAGS, spec: 'dimensions' },
      { name: 'Cooler bag', methods: BAGS, spec: 'dimensions' },
    ],
  },
  {
    label: 'Drinkware',
    items: [
      { name: 'Mug', methods: DRINKWARE, spec: 'capacity' },
      { name: 'Tumbler', methods: DRINKWARE, spec: 'capacity' },
      { name: 'Water bottle', methods: DRINKWARE, spec: 'capacity' },
      { name: 'Can cooler', methods: ['Screen print', 'Full wrap sublimation'], spec: 'capacity' },
      {
        name: 'Glass',
        methods: ['Screen print', 'Pad print', 'Laser engraving'],
        spec: 'capacity',
      },
    ],
  },
  {
    label: 'Desk and office',
    items: [
      { name: 'Mousepad', methods: ['Sublimation', 'Screen print'], spec: 'dimensions' },
      {
        name: 'Notebook',
        methods: ['Screen print', 'Pad print', 'Laser engraving'],
        spec: 'dimensions',
      },
      { name: 'Pen', methods: SMALL },
      { name: 'Lanyard', methods: ['Screen print', 'Sublimation'], spec: 'dimensions' },
      { name: 'Badge holder', methods: SMALL, spec: 'dimensions' },
    ],
  },
  {
    label: 'Small items',
    items: [
      { name: 'Keychain', methods: SMALL },
      { name: 'Sticker', methods: ['Digital print with die cut'], spec: 'dimensions' },
      { name: 'Magnet', methods: SMALL, spec: 'dimensions' },
      { name: 'Pin', methods: SMALL, spec: 'dimensions' },
      { name: 'Bottle opener', methods: SMALL },
    ],
  },
  {
    label: 'Other',
    items: [
      { name: 'Umbrella', methods: ['Screen print', 'Heat transfer'] },
      { name: 'Towel', methods: ['Embroidery', 'Sublimation', 'Screen print'], spec: 'dimensions' },
      { name: MERCH_OTHER, methods: [] },
    ],
  },
];

const itemsOf = (groups: readonly MerchGroup[]) => groups.flatMap((g) => g.items);

/** Every item name, in list order: the options of the item question. */
export function merchItemNamesOf(groups: readonly MerchGroup[] = MERCH_GROUPS): string[] {
  return itemsOf(groups).map((i) => i.name);
}

/** Methods that print with inks, so the number of ink colours matters. */
export const INK_METHODS = ['Screen print', 'Pad print'];

export const MERCH_SPEC_LABELS: Record<MerchSpec, string> = {
  sizes: 'Sizes and fit',
  capacity: 'Capacity',
  dimensions: 'Dimensions',
};

/**
 * The list as the team keeps it (the "Merch items" page). It travels with the request
 * (`RequestFormData.merch`), so the form, the chat and the brief of one request agree even
 * after the list changes.
 */
export const merchCatalogSchema = z
  .array(
    z.object({
      label: z.string().trim().min(1).max(60),
      items: z
        .array(
          z.object({
            name: z
              .string()
              .trim()
              .min(1)
              .max(60)
              .regex(/^[^|]+$/, 'An item name cannot contain "|".'),
            methods: z.array(z.string().trim().min(1).max(60)).max(12),
            spec: z.enum(['sizes', 'capacity', 'dimensions']).optional(),
          }),
        )
        .max(60),
    }),
  )
  .min(1)
  .max(20);

/**
 * "T-shirt|black, white" → { item: "T-shirt", colors: "black, white" }. The colours are kept as
 * typed (a trailing space while typing stays); `merchItemsLabel` tidies them for the brief.
 */
export function parseMerchItem(entry: string): { item: string; colors: string } {
  const at = entry.indexOf('|');
  return at < 0
    ? { item: entry.trim(), colors: '' }
    : { item: entry.slice(0, at).trim(), colors: entry.slice(at + 1) };
}

export function merchItemEntry(item: string, colors: string): string {
  return colors.trim() ? `${item}|${colors}` : item;
}

/** The picked item names; an answer typed before the list existed counts as none. */
export function merchItemNames(value: unknown): string[] {
  return Array.isArray(value) ? value.map((v) => parseMerchItem(String(v)).item) : [];
}

/** "T-shirt (black, white), Mug" for the brief. */
export function merchItemsLabel(value: string[]): string {
  return value
    .map((v) => {
      const { item, colors } = parseMerchItem(v);
      return colors.trim() ? `${item} (${colors.trim()})` : item;
    })
    .join(', ');
}

/**
 * The print methods for the picked items, in the order of the list. With nothing picked (or only
 * an item without methods) every method is offered.
 */
export function merchMethodsFor(
  items: readonly string[],
  groups: readonly MerchGroup[] = MERCH_GROUPS,
): string[] {
  const all = [...new Set(itemsOf(groups).flatMap((i) => i.methods))];
  const known = itemsOf(groups).filter((i) => items.includes(i.name) && i.methods.length);
  if (!known.length) return [...all, 'Other'];
  const picked = new Set(known.flatMap((i) => i.methods));
  return [...all.filter((m) => picked.has(m)), 'Other'];
}

/** Which "size and qualities" questions the picked items need. */
export function merchSpecsFor(
  items: readonly string[],
  groups: readonly MerchGroup[] = MERCH_GROUPS,
): MerchSpec[] {
  const specs = new Set(
    itemsOf(groups)
      .filter((i) => items.includes(i.name))
      .flatMap((i) => i.spec ?? []),
  );
  if (items.includes(MERCH_OTHER)) specs.add('dimensions');
  return (['sizes', 'capacity', 'dimensions'] as const).filter((s) => specs.has(s));
}

/** A model's answer ("T-shirt|black, white", "mug") as a stored entry; null when not on the list. */
export function cleanMerchItem(
  raw: string,
  names: readonly string[] = merchItemNamesOf(),
): string | null {
  const { item, colors } = parseMerchItem(raw);
  const name = names.find((n) => n.toLowerCase() === item.toLowerCase());
  return name ? merchItemEntry(name, colors.trim()) : null;
}

/** The list with "Other item" at the end, whatever was saved: a request can always name one. */
export function withOtherItem(groups: readonly MerchGroup[]): MerchGroup[] {
  const cleaned = groups
    .map((g) => ({ ...g, items: g.items.filter((i) => i.name !== MERCH_OTHER) }))
    .filter((g) => g.items.length);
  const last = cleaned.at(-1);
  const other = { name: MERCH_OTHER, methods: [] };
  if (last && last.label.toLowerCase() === 'other')
    return [...cleaned.slice(0, -1), { ...last, items: [...last.items, other] }];
  return [...cleaned, { label: 'Other', items: [other] }];
}
