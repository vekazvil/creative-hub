import type { Metadata } from 'next';

import { HelpPage } from '@/components/help/help-page';
import { sessionHelp } from '@/lib/help/viewer';

export const metadata: Metadata = { title: 'Help' };

/** How Creative Hub works, for the role of whoever is signed in. */
export default async function HelpIndexPage() {
  return <HelpPage pack={await sessionHelp()} />;
}
