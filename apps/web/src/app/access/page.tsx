import type { Metadata } from 'next';
import Link from 'next/link';

import { AuthShell } from '@/components/auth/auth-shell';
import { safeAccessNext } from '@/lib/access-key';

import { AccessForm } from './access-form';

export const metadata: Metadata = { title: 'Access key' };

/** The access key, asked before the public request and status pages. */
export default async function AccessPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  return (
    <AuthShell
      title="Enter the access key"
      description="Sending a request without an account needs the key the creative team gave you. You only enter it once on this device."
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
