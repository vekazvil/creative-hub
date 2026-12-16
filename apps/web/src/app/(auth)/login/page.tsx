import type { Metadata } from 'next';

import { env } from '@/lib/env';
import { isActiveLink } from '@/lib/public-links';

import { LoginForm } from './login-form';

export const metadata: Metadata = { title: 'Sign in' };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; reset?: string }>;
}) {
  const { next, reset } = await searchParams;
  const guest = env().GUEST_LINK_TOKEN;
  // Only offered when the link opens here: a token from another database would 404.
  const guestOk = !!guest && (await isActiveLink(guest));
  return (
    <LoginForm
      next={next}
      passwordReset={reset === '1'}
      guestHref={guestOk ? `/l/${guest}` : undefined}
    />
  );
}
