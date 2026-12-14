'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import {
  addApprover,
  importApproversFromMonday,
  removeApprover,
  updateApprover,
} from '@/lib/approvers';
import { listAccounts, requireAdmin, setRole } from '@/lib/roles';
import { saveWorkflowPeople } from '@/lib/outbound-emails';

const fields = z.object({
  name: z.string().trim().min(1, 'Add a name.').max(120),
  title: z.string().trim().max(120).optional(),
});

export async function createApprover(input: { name: string; email: string; title?: string }) {
  const { user } = await requireAdmin();
  const parsed = fields
    .extend({ email: z.email('Add a valid email.').trim() })
    .safeParse({ ...input, email: input.email.trim() });
  if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0]!.message };
  const res = await addApprover(parsed.data, user.email);
  if (res.ok) revalidatePath('/people');
  return res;
}

export async function editApprover(id: string, input: { name: string; title?: string }) {
  await requireAdmin();
  const parsed = fields.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0]!.message };
  await updateApprover(z.uuid().parse(id), parsed.data);
  revalidatePath('/people');
  return { ok: true as const };
}

export async function deleteApprover(id: string) {
  await requireAdmin();
  await removeApprover(z.uuid().parse(id));
  revalidatePath('/people');
}

/** "Import from Monday": the people of the team's Monday account join the list. */
export async function importFromMonday() {
  const { user } = await requireAdmin();
  if (!process.env.MONDAY_API_TOKEN)
    return { ok: false as const, error: 'Monday isn’t connected.' };
  try {
    const res = await importApproversFromMonday(user.email);
    revalidatePath('/people');
    return { ok: true as const, ...res };
  } catch (error) {
    console.error('approver import failed', error);
    return { ok: false as const, error: 'Couldn’t read the people from Monday. Try again.' };
  }
}

/** Makes an account an admin or an employee. The last admin cannot be taken away. */
export async function changeRole(userId: string, role: 'admin' | 'employee') {
  await requireAdmin();
  const id = z.uuid().parse(userId);
  const next = z.enum(['admin', 'employee']).parse(role);
  const accounts = await listAccounts();
  const target = accounts.find((a) => a.id === id);
  if (!target) return { ok: false as const, error: 'That account no longer exists.' };
  if (target.fixed)
    return { ok: false as const, error: 'This admin is set in the app’s configuration.' };
  if (next === 'employee' && accounts.filter((a) => a.role === 'admin').length <= 1)
    return { ok: false as const, error: 'Name another admin first: someone has to stay one.' };
  await setRole(id, next);
  revalidatePath('/people');
  return { ok: true as const };
}

/** Finance, legal, the packaging contact and the fallback email approvers. Admins only. */
export async function saveWorkflowPeopleAction(input: unknown) {
  const { user } = await requireAdmin();
  const shape = z.object({
    finance: z.object({ name: z.string().max(120), email: z.string().max(320) }),
    legal: z.object({ name: z.string().max(120), email: z.string().max(320) }),
    packaging: z.object({ name: z.string().max(120), email: z.string().max(320) }),
    emailApprovers: z.array(z.string().max(320)).max(10),
  });
  const parsed = shape.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: 'Check the names and emails.' };
  const isEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim());
  // An email that is typed must be one; an empty row means nobody has that role.
  for (const role of ['finance', 'legal', 'packaging'] as const) {
    const email = parsed.data[role].email.trim();
    if (email && !isEmail(email))
      return { ok: false as const, error: `“${email}” is not an email address.` };
  }
  const bad = parsed.data.emailApprovers.find((e) => !isEmail(e));
  if (bad) return { ok: false as const, error: `“${bad}” is not an email address.` };
  await saveWorkflowPeople(parsed.data, user.email);
  revalidatePath('/people');
  return { ok: true as const };
}
