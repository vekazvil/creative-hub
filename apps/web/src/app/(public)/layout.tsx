import type { ReactNode } from 'react';

import { PublicSidebar, PublicTopbar } from '@/components/public/public-sidebar';
import { isActiveLink } from '@/lib/public-links';

/**
 * Pages anyone with the link can open: no sign-in. The same shell as the app, with a sidebar
 * of what a visitor can do instead of the app's pages.
 */
export default async function PublicLayout({ children }: { children: ReactNode }) {
  // Pages outside a link (/track, surveys) start new requests on the shared link, when it is live.
  const shared = process.env.GUEST_LINK_TOKEN?.trim();
  const fallbackToken = shared && (await isActiveLink(shared)) ? shared : undefined;
  return (
    <div className="flex min-h-dvh bg-canvas [--footer-h:0px] [--header-h:57px] lg:[--header-h:0px]">
      <PublicSidebar fallbackToken={fallbackToken} />
      <div className="flex min-w-0 flex-1 flex-col">
        <PublicTopbar fallbackToken={fallbackToken} />
        {/* Block wrapper so pages' `mx-auto max-w-*` keep their full width inside the flex column. */}
        <div className="flex-1 lg:pt-4">{children}</div>
      </div>
    </div>
  );
}
