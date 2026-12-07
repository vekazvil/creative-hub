import { findApprover, matchApprover, type Approver } from './approvers';

/*
 * The person involved in context (`point_of_contact`): who knows more about the request, or
 * approves it. Someone on the People list is stored as their email; someone who is not is
 * stored as "Name <email>", as the requester typed them, so the tool can still reach them.
 */

const EMAIL = /^[^\s@<>()]+@[^\s@<>()]+\.[^\s@<>()]+$/;

export function isEmail(text: string): boolean {
  return EMAIL.test(text.trim());
}

/** "Ana Ruiz <ana@x.com>" for someone not on the list. */
export function personValue(name: string, email: string): string {
  const n = name.replace(/[<>]/g, '').trim();
  const e = email.trim().toLowerCase();
  return n ? `${n} <${e}>` : e;
}

/** The person a stored answer names, with the name from the People list when they are on it. */
export function involvedPerson(
  value: unknown,
  approvers: readonly Approver[] = [],
): { name: string | null; email: string } | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  const typed = /^(.*?)\s*<([^<>]+)>\s*$/.exec(value.trim());
  const email = (typed ? typed[2]! : value).trim().toLowerCase();
  if (!isEmail(email)) return null;
  const known = findApprover(approvers, email);
  return { name: known?.name ?? (typed?.[1]?.trim() || null), email };
}

/**
 * A person the chat heard: someone on the list (by name or email), or a new person with a
 * name and an email. A name alone is not enough to reach them.
 */
export function cleanPersonAnswer(values: string[], approvers: readonly Approver[]): string | null {
  for (const v of values) {
    const hit = matchApprover(approvers, v);
    if (hit) return hit.email;
  }
  const joined = values.join(' ').trim();
  const typed = /^(.*?)\s*<([^<>]+)>\s*$/.exec(joined);
  if (typed && isEmail(typed[2]!)) return personValue(typed[1]!, typed[2]!);
  const email = /[^\s@<>()]+@[^\s@<>()]+\.[^\s@<>(),;]+/.exec(joined)?.[0];
  if (!email) return null;
  const name = joined
    .replace(email, '')
    .replace(/[<>(),;]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return personValue(name, email);
}
