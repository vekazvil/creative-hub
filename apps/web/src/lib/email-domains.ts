import 'server-only';

import { cleanDomain } from '@creative-hub/core';
import { schema } from '@creative-hub/db';
import { eq } from 'drizzle-orm';
import { z } from 'zod';

import { getDb } from './db';
import { env } from './env';

const { settings } = schema;
const KEY = 'email_domains';

const stored = z.object({ domains: z.array(z.string()) });

/**
 * The email domains that may create an account. Admins keep the list on the "Email domains"
 * page; until they first save it, `AUTH_ALLOWED_EMAIL_DOMAINS` applies, so nothing changes
 * when this ships. An empty list (only possible through the environment) lets anyone register.
 */
export async function getAllowedDomains(): Promise<{
  domains: string[];
  source: 'admin' | 'env';
  updatedBy?: string;
  updatedAt?: Date;
}> {
  const [row] = await getDb().select().from(settings).where(eq(settings.key, KEY)).limit(1);
  const parsed = row ? stored.safeParse(row.value) : undefined;
  if (row && parsed?.success)
    return {
      domains: parsed.data.domains,
      source: 'admin',
      updatedBy: row.updatedByEmail,
      updatedAt: row.updatedAt,
    };
  return { domains: env().allowedEmailDomains, source: 'env' };
}

/** Saves the whole list, cleaned and without repeats. The caller has checked it is not empty. */
export async function saveAllowedDomains(domains: string[], by: string) {
  const value = {
    domains: [...new Set(domains.flatMap((d) => cleanDomain(d) ?? []))].sort(),
  };
  await getDb()
    .insert(settings)
    .values({ key: KEY, value, updatedByEmail: by })
    .onConflictDoUpdate({
      target: settings.key,
      set: { value, updatedByEmail: by, updatedAt: new Date() },
    });
  return value.domains;
}
