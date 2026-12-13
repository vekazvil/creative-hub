import { OUTSIDE_CONTACTS_FIELD, parseContacts } from './contacts';
import { isFilled } from './sections';
import type { FieldValues, RequestFormData, WorkType } from './types';

/*
 * How heavy a request is, read from what the brief already says. A request that uses a lot of
 * resources (a retailer, a vendor, a shoot, many SKUs, packaging, something produced or bought)
 * gets a heavier workflow; a simple one stays straightforward.
 *
 * The thresholds are a first version, to be confirmed by the creative team.
 */

export type ComplexitySignal =
  'retailer' | 'vendor' | 'shoot' | 'many_skus' | 'packaging' | 'produced' | 'campaign' | 'legal';

export interface Complexity {
  level: 'simple' | 'complex';
  signals: ComplexitySignal[];
}

/** More products than this is "many SKUs". */
export const MANY_SKUS = 10;
/** This many signals make a request complex. Packaging and campaigns always are. */
export const COMPLEX_FROM = 2;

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
  add('retailer', anyFilled(RETAILER_FIELDS) || contacts.some((c) => c.role === 'Retailer'));
  add('vendor', anyFilled(VENDOR_FIELDS) || contacts.some((c) => c.role === 'Vendor'));
  add('shoot', SHOOT_TYPES.has(type.id) || pieces.some((p) => SHOOT_TYPES.has(p.type)));
  add('many_skus', productCount(v) > MANY_SKUS);
  add('packaging', type.id === 'pack');
  add('produced', type.budget);
  add('campaign', type.id === 'campaign');
  add(
    'legal',
    all.some(
      (x) =>
        /^(yes|not sure)$/i.test(said(x, 'legal_or_compliance_check')) ||
        said(x, 'is_it_a_giveaway') === 'Yes',
    ),
  );
  const complex =
    signals.includes('packaging') || signals.includes('campaign') || signals.length >= COMPLEX_FROM;
  return { level: complex ? 'complex' : 'simple', signals };
}
