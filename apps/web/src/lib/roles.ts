import 'server-only';

import { schema } from '@creative-hub/db';
import { asc, eq } from 'drizzle-orm';
import { redirect } from 'next/navigation';
import { cache } from 'react';

import { getDb } from './db';
import { requireSession } from './session';

const { users } = schema;

export type Role = 'admin' | 'employee';

/** Always admins, whatever the account says: how the first admin gets in. Comma-separated. */
function envAdmins(): string[] {
  return (process.env.ADMIN_EMAILS ?? '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

const adminEmails = cache(async (): Promise<Set<string>> => {
  const rows = await getDb()
    .select({ email: users.email })
    .from(users)
    .where(eq(users.role, 'admin'));
  return new Set([...envAdmins(), ...rows.map((r) => r.email.toLowerCase())]);
});

/**
 * The admin who owns what the app makes for itself (the sign-in page's link): the first one in
 * ADMIN_EMAILS, else the admin account made first. Null while nobody is an admin.
 */
export async function firstAdminEmail(): Promise<string | null> {
  const fromEnv = envAdmins()[0];
  if (fromEnv) return fromEnv;
  const [row] = await getDb()
    .select({ email: users.email })
    .from(users)
    .where(eq(users.role, 'admin'))
    .orderBy(asc(users.createdAt))
    .limit(1);
  return row?.email.toLowerCase() ?? null;
}

/**
 * Two roles. An admin sees everything and manages the lists; an employee sees their own work.
 * Until somebody is an admin (no `ADMIN_EMAILS`, nobody promoted), everyone counts as one, so
 * a fresh install is not locked: name the first admin to switch that off.
 */
export async function roleOf(email: string): Promise<Role> {
  const admins = await adminEmails();
  return admins.size === 0 || admins.has(email.toLowerCase()) ? 'admin' : 'employee';
}

export async function isAdmin(email: string) {
  return (await roleOf(email)) === 'admin';
}

/** No admin is named yet, so everyone is treated as one. Shown as a warning to set it up. */
export async function rolesNotSetUp() {
  return (await adminEmails()).size === 0;
}

/** Session of an admin; anyone else goes back to Home. */
export async function requireAdmin() {
  const session = await requireSession();
  if (!(await isAdmin(session.user.email))) redirect('/');
  return session;
}

export async function listAccounts() {
  const rows = await getDb()
    .select({ id: users.id, name: users.name, email: users.email, role: users.role })
    .from(users)
    .orderBy(asc(users.name));
  const fixed = new Set(envAdmins());
  return rows.map((r) => ({
    ...r,
    role: (fixed.has(r.email.toLowerCase()) || r.role === 'admin' ? 'admin' : 'employee') as Role,
    /** Named in ADMIN_EMAILS: cannot be changed here. */
    fixed: fixed.has(r.email.toLowerCase()),
  }));
}

export async function setRole(userId: string, role: Role) {
  await getDb().update(users).set({ role }).where(eq(users.id, userId));
}
