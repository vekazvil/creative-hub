'use server';

import { cleanDomain } from '@creative-hub/core';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { saveAllowedDomains } from '@/lib/email-domains';
import { requireAdmin } from '@/lib/roles';

/**
 * Saves the list of email domains that may create an account. Never empty: an empty list
 * would let anyone register.
 */
export async function saveEmailDomains(domains: string[]) {
  const { user } = await requireAdmin();
  const parsed = z.array(z.string().max(300)).max(200).safeParse(domains);
  if (!parsed.success) return { ok: false as const, error: 'Check the list.' };
  const bad = parsed.data.find((d) => !cleanDomain(d));
  if (bad) return { ok: false as const, error: `“${bad}” is not a domain.` };
  if (!parsed.data.length)
    return { ok: false as const, error: 'Keep at least one domain, or anyone could sign up.' };
  const saved = await saveAllowedDomains(parsed.data, user.email);
  revalidatePath('/domains');
  return { ok: true as const, domains: saved };
}
