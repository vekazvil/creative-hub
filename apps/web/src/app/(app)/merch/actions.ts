'use server';

import { MERCH_GROUPS, merchCatalogSchema, type MerchGroup } from '@creative-hub/core';
import { revalidatePath } from 'next/cache';

import { saveMerchCatalog } from '@/lib/merch-catalog';
import { requireAdmin } from '@/lib/roles';

/** Saves the whole list. Requests already sent keep the list they were sent with. */
export async function saveMerchItems(groups: MerchGroup[]) {
  const { user } = await requireAdmin();
  const parsed = merchCatalogSchema.safeParse(groups);
  if (!parsed.success)
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? 'Check the list.' };
  const names = parsed.data.flatMap((g) => g.items.map((i) => i.name.toLowerCase()));
  const twice = names.find((n, i) => names.indexOf(n) !== i);
  if (twice) return { ok: false as const, error: `“${twice}” is on the list twice.` };
  await saveMerchCatalog(parsed.data as MerchGroup[], user.email);
  revalidatePath('/merch');
  return { ok: true as const };
}

/** Back to the list the tool started with. */
export async function resetMerchItems() {
  const { user } = await requireAdmin();
  await saveMerchCatalog(MERCH_GROUPS, user.email);
  revalidatePath('/merch');
  return { ok: true as const };
}
