import { z } from 'zod';

import { parseContacts, type OutsideContact } from './contacts';
import { involvedPerson } from './involved';
import { F } from './sections';
import type { StartItem } from './start-later';
import type { RequestFormData } from './types';
import type { WorkflowPeople } from './workflow-people';

/*
 * The email the agent writes to a request's point of contact, asking only for what the team
 * still needs to start. It is a draft: the project's owner reads it, changes it if needed and
 * approves it before anything is sent (Nabor, 14 Dec 2026: the owner, else the fallback
 * approvers).
 */

export interface EmailRecipient {
  name: string;
  email: string;
  /** "Retailer", "Vendor", "Other", or "Person involved" for the internal point of contact. */
  role: string;
  company: string;
  note: string;
}

const outside = (c: OutsideContact): EmailRecipient => ({
  name: c.name || c.company || c.email,
  email: c.email,
  role: c.role,
  company: c.company,
  note: c.note,
});

/**
 * Who the agent writes to: every outside contact with an email; without one, the person
 * involved in context. The same address once.
 */
export function emailRecipients(data: Pick<RequestFormData, 'values'>): EmailRecipient[] {
  const contacts = parseContacts(data.values[F.outsideContacts])
    .filter((c) => c.email.includes('@'))
    .map(outside);
  const involved = involvedPerson(data.values[F.contact]);
  const list =
    contacts.length || !involved
      ? contacts
      : [
          {
            name: involved.name ?? involved.email,
            email: involved.email,
            role: 'Person involved',
            company: '',
            note: '',
          },
        ];
  const seen = new Set<string>();
  return list.filter((r) => !seen.has(r.email) && !!seen.add(r.email));
}

const emailsIn = (value: unknown) =>
  [value ?? []]
    .flat()
    .flatMap((v) => (typeof v === 'string' && v.includes('@') ? [v.trim().toLowerCase()] : []));

/**
 * Who approves an email to an outside contact: the project's owners; when no owner is set, the
 * fallback approvers the admins keep, in their order.
 */
export function emailApprovers(
  data: Pick<RequestFormData, 'values'>,
  people: Pick<WorkflowPeople, 'emailApprovers'>,
): string[] {
  const owners = emailsIn(data.values[F.owner]);
  return owners.length ? [...new Set(owners)] : [...people.emailApprovers];
}

export const contactEmailSchema = z.object({
  /** False when nothing on the list is this person's to answer: no email is drafted. */
  send: z.boolean(),
  subject: z.string(),
  body: z.string(),
  /** The ids of the items the email asks for. */
  asks: z.array(z.string()),
});
export type ContactEmailResult = z.infer<typeof contactEmailSchema>;

export interface ContactEmailFacts {
  recipient: EmailRecipient;
  items: readonly Pick<StartItem, 'id' | 'label'>[];
  project: string;
  typeName: string;
  brand: string | null;
  requesterName: string;
  firstDraft: string | null;
  finalFiles: string | null;
}

export function contactEmailInstructions(f: ContactEmailFacts): string {
  const r = f.recipient;
  return [
    'You write one short email for the creative team of Vilore Foods to a point of contact on a project. The team cannot start the work until some information arrives. Ask this person only for what they can provide.',
    '',
    `PROJECT: ${f.project} (${f.typeName}${f.brand ? `, ${f.brand}` : ''}). Requested by ${f.requesterName}.`,
    f.firstDraft || f.finalFiles
      ? `DATES: ${[f.firstDraft && `first draft ${f.firstDraft}`, f.finalFiles && `final files ${f.finalFiles}`].filter(Boolean).join(', ')}.`
      : '',
    `TO: ${r.name}${r.company ? `, ${r.company}` : ''} (${r.role})${r.note ? `. Note from the requester: ${r.note}` : ''}.`,
    '',
    'STILL MISSING (id: what):',
    ...f.items.map((i) => `${i.id}: ${i.label}`),
    '',
    'RULES',
    "- Ask only for items from the list that this person would know or hold. A retailer knows the retailer's specs, sizes, dates and requirements. A vendor (printer, studio, agency) knows production specs, templates, formats and quotes. The person involved inside the company can supply products, SKUs, files and approvals. Nobody outside the company is asked about budget.",
    '- Set "send" to false, with empty subject and body, when nothing on the list is theirs to answer.',
    '- "asks" lists the ids of the items you asked for, exactly as given.',
    '- Plain text, no markdown. A greeting with their first name, one sentence on what the project is, the questions as a short list in plain words (not the form labels), one line saying a reply to this email is enough, and a sign-off "Vilore Foods creative team". Under 130 words.',
    '- Say nothing the list and the facts above do not say: no prices, no promises, no dates other than the ones given.',
    '- Write in English.',
  ]
    .filter((line, i, all) => line !== '' || all[i - 1] !== '')
    .join('\n');
}

/** The email without AI: every open item, in plain words. Used when no model is connected. */
export function plainContactEmail(f: ContactEmailFacts): ContactEmailResult {
  const first = f.recipient.name.split(/\s+/)[0] || 'there';
  return {
    send: f.items.length > 0,
    subject: `${f.project}: a few details we need to start`,
    body: [
      `Hi ${first},`,
      '',
      `We are starting work on ${f.project} for ${f.requesterName} and need a few details before we can begin:`,
      '',
      ...f.items.map((i) => `- ${i.label}`),
      '',
      'A reply to this email is enough.',
      '',
      'Thank you,',
      'Vilore Foods creative team',
    ].join('\n'),
    asks: f.items.map((i) => i.id),
  };
}

/** What the model returned, kept to the items that exist and to sizes an email should have. */
export function normalizeContactEmail(
  result: ContactEmailResult,
  items: readonly Pick<StartItem, 'id'>[],
): ContactEmailResult | null {
  const known = new Set(items.map((i) => i.id));
  const asks = [...new Set(result.asks.filter((id) => known.has(id)))];
  const subject = result.subject.replace(/\s+/g, ' ').trim().slice(0, 150);
  const body = result.body.trim().slice(0, 3000);
  if (!result.send || !asks.length || !subject || body.length < 20) return null;
  return { send: true, subject, body, asks };
}
