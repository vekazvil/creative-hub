import type { Metadata } from 'next';
import Link from 'next/link';

import { AuthShell } from '@/components/auth/auth-shell';
import { safeAccessNext } from '@/lib/access-key';

import { AccessForm } from './access-form';

export const metadata: Metadata = { title: 'Access key' };

/** The access key, asked before the public request and status pages: email first, then the key. */
export default async function AccessPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  return (
    <AuthShell
      title="Get your access key"
      description="Sending a request without an account needs an access key. Enter your work email and we’ll send it to you. You only do this once on this device."
      footer={
        <>
          Have an account?{' '}
          <Link href="/login" className="font-medium text-primary hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <AccessForm next={safeAccessNext(next)} />
    </AuthShell>
  );
}
