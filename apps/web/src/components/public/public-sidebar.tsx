'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { HubIcon } from '@/components/app/hub-icon';
import { NavLink } from '@/components/app/nav-link';
import { PowerhouseLogo } from '@/components/brand/logo';

/** The public link the visitor is on (`/l/<token>/…`), else the shared one the layout passes. */
function useLinkBase(fallbackToken?: string) {
  const token = /^\/l\/([^/]+)/.exec(usePathname())?.[1] ?? fallbackToken;
  return token ? `/l/${token}` : undefined;
}

const newRequest =
  'flex h-[41px] shrink-0 items-center justify-center gap-2 rounded-full bg-ink text-sm font-medium text-white transition-all duration-200 ease-(--ease-apple) outline-none hover:bg-ink/90 focus-visible:ring-4 focus-visible:ring-ink/20 active:scale-[0.98]';

/**
 * The sidebar of the public pages, built like the app's: the agency logo, "New request", the
 * pages a visitor can use, and at the bottom a way in for people with an account. There is no
 * account here, so no account menu.
 */
export function PublicSidebar({ fallbackToken }: { fallbackToken?: string }) {
  const base = useLinkBase(fallbackToken);
  return (
    <aside className="sticky top-0 hidden h-dvh w-(--sidebar-w) shrink-0 flex-col overflow-y-auto border-r border-line bg-white p-7 lg:flex">
      <Link
        href={base ? `${base}/forms` : '/track'}
        aria-label="Creative Hub, start"
        className="self-start rounded-lg outline-none focus-visible:ring-4 focus-visible:ring-ink/15"
      >
        <PowerhouseLogo />
      </Link>
      <p className="mt-[23px] text-[15px] leading-none font-medium text-subtle">Creative Hub</p>
      {base && (
        <Link href={`${base}/forms`} className={`mt-[14px] ${newRequest}`}>
          New request
          <HubIcon name="arrow-button" box={15} />
        </Link>
      )}

      <hr className="mt-[26px] border-line" />

      <nav aria-label="Main" className="mt-7 flex flex-col gap-1">
        {base && (
          <>
            <NavLink href={`${base}/forms`} icon="doc">
              Pick a form
            </NavLink>
            <NavLink href={`${base}/ai`} icon="spark-lg">
              Describe it
            </NavLink>
          </>
        )}
        <NavLink href="/track" icon="list">
          Your requests
        </NavLink>
        {base && (
          <NavLink href={`${base}/help`} icon="help">
            How it works
          </NavLink>
        )}
      </nav>

      <div className="mt-auto pt-7">
        <div className="rounded-[18px] bg-field p-4 text-[13px] leading-snug text-subtle">
          <p className="font-medium text-ink">No account needed</p>
          <p className="mt-1">
            You were sent a shared link. Requests go straight to the creative team.
          </p>
        </div>
        <div className="mt-[14px] border-t border-hairline pt-[14px] text-[14px] text-subtle">
          Have an account?{' '}
          <Link
            href="/login"
            className="font-medium text-ink underline underline-offset-2 transition-colors hover:text-ink/70"
          >
            Sign in
          </Link>
        </div>
      </div>
    </aside>
  );
}

/** Below the width where the sidebar shows: the app name, and the two ways on. */
export function PublicTopbar({ fallbackToken }: { fallbackToken?: string }) {
  const base = useLinkBase(fallbackToken);
  return (
    <header className="flex h-(--header-h) shrink-0 items-center gap-2.5 border-b border-line bg-white px-4 sm:px-6 lg:hidden">
      <Link
        href={base ? `${base}/forms` : '/track'}
        className="rounded-lg text-[17px] font-semibold tracking-tight outline-none focus-visible:ring-4 focus-visible:ring-ink/15"
      >
        Creative Hub
      </Link>
      <div className="ml-auto flex items-center gap-2">
        {base && (
          <Link
            href={`${base}/help`}
            className="hidden rounded-full px-3 py-2 text-sm font-medium text-subtle transition-colors outline-none hover:text-ink focus-visible:ring-4 focus-visible:ring-ink/15 sm:block"
          >
            How it works
          </Link>
        )}
        <Link
          href="/track"
          className="rounded-full px-3 py-2 text-sm font-medium text-subtle transition-colors outline-none hover:text-ink focus-visible:ring-4 focus-visible:ring-ink/15"
        >
          Your requests
        </Link>
        {base && (
          <Link href={`${base}/forms`} className={`${newRequest} h-9 px-4`}>
            New request
          </Link>
        )}
      </div>
    </header>
  );
}
