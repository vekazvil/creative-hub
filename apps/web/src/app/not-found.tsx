import Link from 'next/link';

import { AuthShell } from '@/components/auth/auth-shell';
import { Button } from '@/components/ui/button';

/**
 * Our own 404, also for `notFound()` on public links that don't exist or were turned off. It
 * uses the sign-in look (field photo, Creative Powerhouse logo, white card) and covers the whole
 * screen, so the header of the public pages doesn't show above it.
 */
export default function NotFound() {
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      <AuthShell
        title="This page isn’t here"
        description="The link may be mistyped, or it was turned off. Ask the person who sent it for a new one."
      >
        <Button asChild variant="ink" size="xl" className="w-full">
          <Link href="/">Go to Creative Hub</Link>
        </Button>
      </AuthShell>
    </div>
  );
}
