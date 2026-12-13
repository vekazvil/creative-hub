import { getSessionCookie } from 'better-auth/cookies';
import { NextResponse, type NextRequest } from 'next/server';

import { ACCESS_COOKIE, hasAccess } from '@/lib/access-key';

// Optimistic redirects based on the session cookie only. Pages still check the real
// session on the server (lib/session.ts) — the cookie can be stale or forged.
const AUTH_PAGES = [
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/check-email',
  '/verify-email',
];

// No account needed, but the access key is (lib/access-key.ts): public request links
// (/l/<token>) and the status page for people who sent a request without an account (/track,
// its own email-code sign-in on top). Server actions post to these paths, so they are covered.
const PUBLIC_PAGES = ['/l', '/track'];
/** Where the access key is typed in. Open to everyone. */
const ACCESS_PAGE = '/access';
/**
 * The survey at close (/s/<token>): open to whoever has the link from the email. The token is
 * the key; the page shows only the name of the request.
 */
const SURVEY_PAGE = '/s';

const under = (pathname: string, p: string) => pathname === p || pathname.startsWith(`${p}/`);

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (PUBLIC_PAGES.some((p) => under(pathname, p))) {
    if (await hasAccess(request.cookies.get(ACCESS_COOKIE)?.value)) return NextResponse.next();
    if (request.method !== 'GET' && request.method !== 'HEAD')
      return new NextResponse('Access key required.', { status: 401 });
    const url = new URL(ACCESS_PAGE, request.url);
    url.searchParams.set('next', pathname + search);
    return NextResponse.redirect(url);
  }
  if (under(pathname, ACCESS_PAGE) || under(pathname, SURVEY_PAGE)) return NextResponse.next();
  const hasSession = !!getSessionCookie(request);
  const isAuthPage = AUTH_PAGES.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  if (!hasSession && !isAuthPage) {
    const url = new URL('/login', request.url);
    if (pathname !== '/') url.searchParams.set('next', pathname + search);
    return NextResponse.redirect(url);
  }
  if (hasSession && (pathname === '/login' || pathname === '/register')) {
    return NextResponse.redirect(new URL('/', request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    '/((?!api|_next/static|_next/image|favicon.ico|icon.svg|.*\\.(?:svg|png|jpg|jpeg|webp|ico)$).*)',
  ],
};
