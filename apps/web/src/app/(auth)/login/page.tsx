import type { Metadata } from 'next';

import { signInLinkToken } from '@/lib/public-links';

import { LoginForm } from './login-form';

export const metadata: Metadata = { title: 'Sign in' };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; reset?: string }>;
}) {
  const { next, reset } = await searchParams;
  // The app's own link for people without an account; made again if it is ever gone.
  const guest = await signInLinkToken();
  return (
    <LoginForm
      next={next}
      passwordReset={reset === '1'}
      guestHref={guest ? `/l/${guest}` : undefined}
    />
  );
}
