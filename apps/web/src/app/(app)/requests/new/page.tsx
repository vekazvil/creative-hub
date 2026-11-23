import type { Metadata } from 'next';

import { getBrands } from '@/lib/brands';
import { freshPastWork } from '@/lib/past-work';

import { NewRequest } from './new-request';

export const metadata: Metadata = { title: 'New request' };

export default async function NewRequestPage() {
  await freshPastWork();
  return <NewRequest brands={await getBrands()} />;
}
