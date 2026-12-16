'use client';

import { motion } from 'motion/react';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { AuthBackdrop } from './auth-backdrop';
import { AuthLogo } from './auth-logo';

/** Links in the sign-in cards: dark and underlined, as in the design. */
export const authLink =
  'font-medium text-ink underline underline-offset-2 transition-colors hover:text-ink/70';

/**
 * Layout shared by every sign-in screen: the white card over the field photo, with the cards of
 * the backdrop around it on wide screens.
 */
export function AuthShell({
  title,
  description,
  children,
  footer,
}: {
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <main className="relative isolate flex min-h-dvh flex-col items-center overflow-hidden bg-ink px-4 py-6 sm:justify-center sm:py-8">
      <AuthBackdrop />
      {/* Below 1280 px the backdrop has no logo: it sits above the card, at 60%. */}
      <Link
        href="/"
        aria-label="Creative Hub home"
        className="mb-4 block h-[115px] w-[150px] rounded-lg focus-visible:ring-4 focus-visible:ring-white/40 focus-visible:outline-none xl:hidden"
      >
        <AuthLogo className="origin-top-left scale-[0.6]" />
      </Link>
      <motion.div
        initial={{ opacity: 0, y: 12, scale: 0.99 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        className="w-full max-w-[420px] rounded-[24px] bg-white p-6 text-ink shadow-[0_4px_2px_rgb(0_0_0/0.25),0_40px_40px_rgb(31_33_36/0.35)] sm:p-8"
      >
        <h1 className="text-[30px] leading-[1.05] font-semibold tracking-[-0.04em] sm:text-[34px]">
          {title}
        </h1>
        {description && (
          <p className="mt-1.5 text-[15px] leading-snug text-subtle">{description}</p>
        )}
        <div className="mt-5">{children}</div>
        {footer && <div className="mt-5 text-[15px] text-subtle">{footer}</div>}
      </motion.div>
    </main>
  );
}
