import type { Metadata } from 'next';

import { env } from '@/lib/env';

import { LoginForm } from './login-form';

export const metadata: Metadata = { title: 'Sign in' };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; reset?: string }>;
}) {
  const { next, reset } = await searchParams;
  const guest = env().GUEST_LINK_TOKEN;
  return (
    <LoginForm
      next={next}
      passwordReset={reset === '1'}
      guestHref={guest ? `/l/${guest}` : undefined}
    />
  );
}
