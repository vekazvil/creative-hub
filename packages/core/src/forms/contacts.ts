import type { FieldValue, FieldValues, WorkType } from './types';

/*
 * Outside contacts (`outside_contacts`): the point of contact at a retailer or a vendor when one
 * is part of the job, e.g. the Walmart rep, the printer or the photo studio. Not the person
 * involved, who is inside the company.
 *
 * A partial contact is accepted ("Mike, Walmart rep, email to follow"): it never blocks the
 * request. A contact nobody can reach yet (no email, no phone) becomes a follow-up task for the
 * team instead.
 *
 * Stored like merch items, one text per contact: "Role|Name|Company|Email|Phone|Note".
 */

export const OUTSIDE_CONTACTS_FIELD = 'outside_contacts';

export const CONTACT_ROLES = ['Retailer', 'Vendor', 'Other'] as const;
export type ContactRole = (typeof CONTACT_ROLES)[number];

export interface OutsideContact {
  role: ContactRole;
  name: string;
  company: string;
  email: string;
  phone: string;
  /** Anything else said about them, e.g. "email to follow". */
  note: string;
}

export const MAX_OUTSIDE_CONTACTS = 8;

/** Work where an outside party is usually part of the job. */
const TYPES_WITH_OUTSIDE_PARTY: ReadonlySet<string> = new Set([
  'sell',
  'ads',
  'pack',
  'event',
  'video',
  'pos',
  'ecom',
  'photo',
  'merch',
  'print',
  'campaign',
]);

const EMAIL = /[^\s@<>()|,;]+@[^\s@<>()|,;]+\.[^\s@<>()|,;]+/;
const FULL_EMAIL = new RegExp(`^${EMAIL.source}$`);
/** A phone number as people write it: 7 to 15 digits, with spaces, dots, dashes or brackets. */
const PHONE = /\+?\(?\d[\d\s().-]{5,18}\d/;

const part = (text: string | undefined, max: number) =>
  (text ?? '')
    .replace(/[|\n\r]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);

/** "Walmart rep" → "Walmart". */
const WHO_AT = /\s+(rep|representative|buyer|contact|team|guy|person)\.?$/i;

const digits = (text: string) => text.replace(/\D/g, '');

function roleOf(text: string | undefined): ContactRole {
  const t = (text ?? '').trim().toLowerCase();
  if (/retail|buyer|store|distribut/.test(t)) return 'Retailer';
  if (/vendor|print|studio|supplier|agency|photograph|copacker|media|publication/.test(t))
    return 'Vendor';
  return CONTACT_ROLES.find((r) => r.toLowerCase() === t) ?? 'Other';
}

/** One stored contact as its parts. Missing parts are empty. */
export function parseContact(entry: string): OutsideContact {
  const [role, name, company, email, phone, note] = entry.split('|');
  return {
    role: roleOf(role),
    name: part(name, 120),
    company: part(company, 120),
    email: part(email, 320).toLowerCase(),
    phone: part(phone, 40),
    note: part(note, 300),
  };
}

export function contactEntry(c: Partial<OutsideContact>): string {
  return [
    c.role ?? 'Other',
    part(c.name, 120),
    part(c.company, 120),
    part(c.email, 320).toLowerCase(),
    part(c.phone, 40),
    part(c.note, 300),
  ].join('|');
}

/** The contacts of an answer, without empty rows. */
export function parseContacts(value: FieldValue | undefined): OutsideContact[] {
  if (!Array.isArray(value)) return [];
  return value.map(parseContact).filter((c) => c.name || c.company || c.email || c.phone);
}

/** A written contact without the separators: "Mike, Walmart rep, mike@walmart.com, 555 123 4567". */
function fromFreeText(text: string): OutsideContact {
  const email = EMAIL.exec(text)?.[0] ?? '';
  let rest = email ? text.replace(email, ' ') : text;
  const phoneHit = PHONE.exec(rest)?.[0] ?? '';
  const phone = digits(phoneHit).length >= 7 ? phoneHit.trim() : '';
  if (phone) rest = rest.replace(phoneHit, ' ');
  const chunks = rest
    .split(/[,;\n]/)
    .map((c) => c.replace(/[<>()]/g, ' ').trim())
    .filter(Boolean);
  const [name = '', second = '', ...more] = chunks;
  // "Walmart rep", "the printer's contact": a short second part says where they are from.
  const company = second.split(/\s+/).length <= 3 ? second.replace(WHO_AT, '').trim() : '';
  const others = company ? more : [second, ...more].filter(Boolean);
  return {
    role: roleOf(text),
    name: part(name, 120),
    company: part(company, 120),
    email: email.toLowerCase(),
    phone: part(phone, 40),
    note: part(others.join(', '), 300),
  };
}

/**
 * A contact as the chat or the form gave it, checked: "Role|Name|Company|Email|Phone|Note", or
 * plain words. An email or phone that is not one is kept in the note, never dropped. Null when
 * there is no name and no company: nobody to follow up with.
 */
export function cleanContact(raw: string): string | null {
  const text = raw.trim();
  if (!text) return null;
  const c = text.includes('|') ? parseContact(text) : fromFreeText(text);
  const extra: string[] = [];
  if (c.email && !FULL_EMAIL.test(c.email)) {
    extra.push(c.email);
    c.email = '';
  }
  if (c.phone && digits(c.phone).length < 7) {
    extra.push(c.phone);
    c.phone = '';
  }
  if (extra.length) c.note = part([c.note, ...extra].filter(Boolean).join(', '), 300);
  if (!c.name && !c.company) return null;
  return contactEntry(c);
}

/** Checked contacts of an answer, each person once. Undefined when none is left. */
export function cleanContacts(values: readonly string[]): string[] | undefined {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const v of values) {
    const entry = cleanContact(v);
    if (!entry) continue;
    const c = parseContact(entry);
    const key = `${c.name.toLowerCase()}|${c.company.toLowerCase()}|${c.email}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(entry);
  }
  return out.length ? out.slice(0, MAX_OUTSIDE_CONTACTS) : undefined;
}

/** We can write or call them. */
export function contactReachable(c: Pick<OutsideContact, 'email' | 'phone'>): boolean {
  return FULL_EMAIL.test(c.email) || digits(c.phone).length >= 7;
}

/** "Mike (Walmart)", "Walmart" or "Mike". */
export function contactName(c: Pick<OutsideContact, 'name' | 'company'>): string {
  if (c.name && c.company) return `${c.name} (${c.company})`;
  return c.name || c.company;
}

/** One contact in words, for the brief: "Retailer: Mike (Walmart), mike@walmart.com · email to follow". */
export function contactLabel(c: OutsideContact): string {
  const reach = [c.email, c.phone].filter(Boolean).join(', ');
  const head = `${c.role === 'Other' ? '' : `${c.role}: `}${contactName(c)}${reach ? `, ${reach}` : ''}`;
  const open = contactReachable(c) ? '' : 'contact details to follow';
  const tail = [c.note, open].filter(Boolean).join('. ');
  return tail ? `${head} · ${tail}` : head;
}

export function contactsLabel(value: FieldValue | undefined): string {
  return parseContacts(value).map(contactLabel).join('\n');
}

/**
 * Follow-up tasks for contacts nobody can reach yet: "Get contact details for Mike (Walmart)".
 * They go to the team with the project; the request is sent either way.
 */
export function contactFollowUps(values: FieldValues | undefined): string[] {
  return parseContacts(values?.[OUTSIDE_CONTACTS_FIELD])
    .filter((c) => !contactReachable(c))
    .map((c) => `Get contact details for ${contactName(c)}`);
}

/** Whether the form asks for outside contacts: work with an outside party, or one already given. */
export function asksOutsideContacts(type: WorkType, values?: FieldValues): boolean {
  return (
    TYPES_WITH_OUTSIDE_PARTY.has(type.id) ||
    parseContacts(values?.[OUTSIDE_CONTACTS_FIELD]).length > 0
  );
}
