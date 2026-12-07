import type { Metadata } from 'next';

import { getMerchCatalog } from '@/lib/merch-catalog';
import { requireAdmin } from '@/lib/roles';

import { MerchEditor } from './editor';

export const metadata: Metadata = { title: 'Merch items' };

export default async function MerchItemsPage() {
  await requireAdmin();
  const groups = await getMerchCatalog();

  return (
    <main className="mx-auto max-w-6xl px-4 pt-10 pb-24 sm:px-6">
      <h1 className="text-[34px] leading-tight font-semibold sm:text-[40px]">Merch items</h1>
      <p className="mt-2 max-w-2xl text-[17px] text-muted-foreground">
        The items a Merch request can pick, the print methods each one allows and the size question
        it asks. Changes show on the form and in the chat right away; requests already sent keep the
        list they were sent with.
      </p>
      <MerchEditor initial={groups} />
    </main>
  );
}
