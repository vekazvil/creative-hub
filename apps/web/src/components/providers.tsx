'use client';

import { MotionConfig } from 'motion/react';
import { Suspense, type ReactNode } from 'react';

import { NavigationProgress } from '@/components/app/navigation-progress';
import { Toaster } from '@/components/ui/sonner';

export function Providers({ children }: { children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user" transition={{ duration: 0.35, ease: [0.32, 0.72, 0, 1] }}>
      {/* Reads the address (search params), so it waits in its own boundary. */}
      <Suspense fallback={null}>
        <NavigationProgress />
      </Suspense>
      {children}
      <Toaster position="top-center" />
    </MotionConfig>
  );
}
