'use client';

import {
  AtSign,
  BellRing,
  CircleHelp,
  ClipboardList,
  Home,
  Link2,
  Loader2,
  LogOut,
  MessageCircle,
  MessageSquareText,
  Plus,
  Shirt,
  Star,
  UserCheck,
  UserRoundCheck,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { startNavigationProgress } from '@/components/app/navigation-progress';
import { authClient } from '@/lib/auth-client';

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('');
}

/** "Test Requester" → "Test R.", as the sidebar shows the account. */
function shortName(name: string) {
  const parts = name.split(/\s+/).filter(Boolean);
  if (parts.length < 2) return name;
  return `${parts[0]} ${parts[parts.length - 1]![0]!.toUpperCase()}.`;
}

const item = 'gap-2.5 rounded-xl px-3 py-2 text-[15px] cursor-pointer';

export function UserMenu({
  user,
  admin = false,
  variant = 'avatar',
}: {
  user: { name: string; email: string };
  admin?: boolean;
  /** `row`: the account as it sits at the bottom of the sidebar, with name and role. */
  variant?: 'avatar' | 'row';
}) {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  async function signOut() {
    setSigningOut(true);
    await authClient.signOut();
    startNavigationProgress();
    router.replace('/login');
    router.refresh();
  }

  return (
    <DropdownMenu>
      {variant === 'row' ? (
        <DropdownMenuTrigger
          className="-mx-1.5 flex w-[calc(100%+0.75rem)] items-center gap-2.5 rounded-xl px-1.5 py-0.5 text-left transition-colors outline-none hover:bg-field focus-visible:ring-4 focus-visible:ring-ink/15 data-[state=open]:bg-field"
          aria-label={`Account menu for ${user.name}`}
        >
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-sky text-[13px] font-semibold text-foreground">
            {initials(user.name)}
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm leading-[17px] font-medium text-foreground">
              {shortName(user.name)}
            </span>
            <span className="mt-0.5 block truncate text-xs leading-[15px] text-subtle">
              {admin ? 'Admin' : 'Requester'} · Pilot
            </span>
          </span>
        </DropdownMenuTrigger>
      ) : (
        <DropdownMenuTrigger
          className="flex size-[42px] items-center justify-center rounded-full bg-sky text-sm font-semibold text-foreground transition-shadow outline-none hover:ring-2 hover:ring-line focus-visible:ring-4 focus-visible:ring-ink/15 data-[state=open]:ring-2 data-[state=open]:ring-line"
          aria-label={`Account menu for ${user.name}`}
        >
          {initials(user.name)}
        </DropdownMenuTrigger>
      )}
      <DropdownMenuContent
        align={variant === 'row' ? 'start' : 'end'}
        side={variant === 'row' ? 'top' : 'bottom'}
        sideOffset={10}
        className="w-64 rounded-2xl border-0 p-1.5 shadow-(--shadow-float) ring-1 ring-black/5 dark:ring-white/10"
      >
        <div className="px-3 pt-2.5 pb-3">
          <div className="truncate text-[15px] font-semibold">{user.name}</div>
          <div className="truncate text-sm text-muted-foreground">{user.email}</div>
        </div>
        {/* Where the sidebar does not show, the main links live here too. */}
        <DropdownMenuGroup className="lg:hidden">
          <DropdownMenuSeparator className="mx-1" />
          <DropdownMenuItem asChild className={item}>
            <Link href="/">
              <Home /> Home
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild className={item}>
            <Link href="/requests/new">
              <Plus /> New request
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild className={item}>
            <Link href="/chat">
              <MessageCircle /> Chat
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild className={item}>
            <Link href="/requests">
              <ClipboardList /> My requests
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild className={item}>
            <Link href="/links">
              <Link2 /> Public links
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild className={item}>
            <Link href="/approvals">
              <UserRoundCheck /> To approve
            </Link>
          </DropdownMenuItem>
        </DropdownMenuGroup>
        {/* The lists admins manage live here on every screen, so the sidebar stays short. */}
        {admin && (
          <DropdownMenuGroup>
            <DropdownMenuSeparator className="mx-1" />
            <DropdownMenuItem asChild className={item}>
              <Link href="/people">
                <UserCheck /> People
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild className={item}>
              <Link href="/domains">
                <AtSign /> Email domains
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild className={item}>
              <Link href="/merch">
                <Shirt /> Merch items
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild className={item}>
              <Link href="/feedback">
                <MessageSquareText /> Feedback
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild className={item}>
              <Link href="/project-feedback">
                <Star /> Project feedback
              </Link>
            </DropdownMenuItem>
          </DropdownMenuGroup>
        )}
        <DropdownMenuSeparator className="mx-1" />
        <DropdownMenuItem asChild className={item}>
          <Link href="/help">
            <CircleHelp /> Help
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild className={item}>
          <Link href="/notifications/settings">
            <BellRing /> Notification settings
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator className="mx-1" />
        <DropdownMenuItem
          className={item}
          disabled={signingOut}
          onSelect={(e) => {
            e.preventDefault();
            void signOut();
          }}
        >
          {signingOut ? <Loader2 className="animate-spin" aria-hidden /> : <LogOut />}{' '}
          {signingOut ? 'Signing out…' : 'Sign out'}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
