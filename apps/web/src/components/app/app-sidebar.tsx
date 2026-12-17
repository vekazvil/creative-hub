import Link from 'next/link';

import { PowerhouseLogo } from '@/components/brand/logo';

import { HubIcon } from './hub-icon';
import { NavLink } from './nav-link';
import { UserMenu } from './user-menu';

/**
 * The sidebar of the app, on wide screens: the agency logo, "New request", the main pages, and
 * at the bottom Help, "New public link" and the account. On narrower screens the top bar carries the
 * account menu with the same links.
 */
export function AppSidebar({
  user,
  admin = false,
  toApprove = 0,
}: {
  user: { name: string; email: string };
  /** Admins also get Approvers here and the lists they manage in the account menu. */
  admin?: boolean;
  /** Urgent requests waiting for a decision, shown on the To approve link. */
  toApprove?: number;
}) {
  return (
    <aside className="sticky top-0 hidden h-dvh w-(--sidebar-w) shrink-0 flex-col overflow-y-auto border-r border-line bg-white p-7 lg:flex">
      <Link
        href="/"
        aria-label="Creative Hub, home"
        className="self-start rounded-lg outline-none focus-visible:ring-4 focus-visible:ring-ink/15"
      >
        <PowerhouseLogo />
      </Link>
      <p className="mt-[23px] text-[15px] leading-none font-medium text-subtle">Creative Hub</p>
      <Link
        href="/requests/new"
        className="mt-[14px] flex h-[41px] shrink-0 items-center justify-center gap-2 rounded-full bg-ink text-sm font-medium text-white transition-all duration-200 ease-(--ease-apple) outline-none hover:bg-ink/90 focus-visible:ring-4 focus-visible:ring-ink/20 active:scale-[0.98]"
      >
        New request
        <HubIcon name="arrow-button" box={15} />
      </Link>

      <hr className="mt-[26px] border-line" />

      <nav aria-label="Main" className="mt-7 flex flex-col gap-1">
        <NavLink href="/" icon="home">
          Home
        </NavLink>
        <NavLink href="/chat" icon="chat">
          Chat
        </NavLink>
        <NavLink href="/requests" icon="list">
          My requests
        </NavLink>
        <NavLink href="/links" icon="link">
          Public links
        </NavLink>
        <NavLink href="/approvals" icon="bell" badge={toApprove}>
          To approve
        </NavLink>
        {admin && (
          <NavLink href="/people" icon="users">
            Approvers
          </NavLink>
        )}
      </nav>

      <div className="mt-auto pt-7">
        <div className="mb-3.5 flex flex-col">
          <NavLink href="/help" icon="help">
            Help
          </NavLink>
        </div>
        <Link
          href="/links?new=1"
          className="flex h-[43.5px] items-center justify-center rounded-full border-[1.25px] border-line bg-sky text-sm font-medium text-foreground transition-all duration-200 ease-(--ease-apple) outline-none hover:bg-sky-strong focus-visible:ring-4 focus-visible:ring-ink/15 active:scale-[0.98]"
        >
          New public link
        </Link>
        <div className="mt-[14px] border-t border-hairline pt-[14px]">
          <UserMenu user={user} admin={admin} variant="row" />
        </div>
      </div>
    </aside>
  );
}
