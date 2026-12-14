import { OUTSIDE_CONTACTS_FIELD, parseContacts } from './contacts';
import { isFilled } from './sections';
import type { FieldValues, RequestFormData, WorkType } from './types';

/*
 * How heavy a request is, read from what the brief already says.
 *
 * Complex, as the creative team defined it (Nabor, 14 Dec 2026): projects with many
 * deliverables, which are campaigns, videos and sometimes presentations. A complex request gets
 * a heavier workflow; a simple one stays straightforward. The other signals (a retailer, a
 * vendor, something produced or bought, a legal check) do not make a request complex: they say
 * which tasks a complex one gets. Packaging is its own rule: every packaging project is reviewed
 * by legal, complex or not.
 */

export type ComplexitySignal =
  | 'campaign'
  | 'video'
  | 'many_deliverables'
  | 'retailer'
  | 'vendor'
  | 'shoot'
  | 'packaging'
  | 'produced'
  | 'legal';

export interface Complexity {
  level: 'simple' | 'complex';
  signals: ComplexitySignal[];
}

/** A presentation with more slides than this has "many deliverables". Our reading; to confirm. */
export const MANY_SLIDES = 30;
/** The signals that make a request complex. */
const COMPLEX: readonly ComplexitySignal[] = ['campaign', 'video', 'many_deliverables'];

const RETAILER_FIELDS = ['retailer_or_distributor', 'retailer_and_stores', 'retailer_or_platform'];
const VENDOR_FIELDS = ['who_prints_it', 'printer_or_copacker_specifications', 'vendor_template'];
const SHOOT_TYPES = new Set(['photo', 'video']);

const said = (values: FieldValues, id: string) => {
  const v = values[id];
  return (Array.isArray(v) ? v.join(' ') : (v ?? '')).trim();
};

/** Products of the brief: picked ones are a list, typed ones are one per line. */
export function productCount(values: FieldValues): number {
  const v = values.products;
  const lines = Array.isArray(v) ? v : (v ?? '').split('\n');
  return lines.filter((l) => l.trim()).length;
}

export function assessComplexity(
  type: WorkType,
  data: Pick<RequestFormData, 'values' | 'pieces'>,
): Complexity {
  const v = data.values;
  const pieces = data.pieces ?? [];
  const all = [v, ...pieces.map((p) => p.values)];
  const contacts = parseContacts(v[OUTSIDE_CONTACTS_FIELD]);
  const anyFilled = (ids: string[]) => all.some((x) => ids.some((id) => isFilled(x[id])));
  const signals: ComplexitySignal[] = [];
  const add = (signal: ComplexitySignal, on: boolean) => {
    if (on) signals.push(signal);
  };
  add('campaign', type.id === 'campaign');
  add('video', type.id === 'video' || pieces.some((p) => p.type === 'video'));
  add('many_deliverables', type.id === 'deck' && Number(said(v, 'slide_count')) > MANY_SLIDES);
  add('retailer', anyFilled(RETAILER_FIELDS) || contacts.some((c) => c.role === 'Retailer'));
  add('vendor', anyFilled(VENDOR_FIELDS) || contacts.some((c) => c.role === 'Vendor'));
  add('shoot', SHOOT_TYPES.has(type.id) || pieces.some((p) => SHOOT_TYPES.has(p.type)));
  add('packaging', type.id === 'pack' || pieces.some((p) => p.type === 'pack'));
  add('produced', type.budget);
  add(
    'legal',
    all.some(
      (x) =>
        /^(yes|not sure)$/i.test(said(x, 'legal_or_compliance_check')) ||
        said(x, 'is_it_a_giveaway') === 'Yes',
    ),
  );
  const complex = signals.some((signal) => COMPLEX.includes(signal));
  return { level: complex ? 'complex' : 'simple', signals };
}
