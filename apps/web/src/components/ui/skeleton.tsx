import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

/** A grey placeholder that softly pulses where content is still loading. */
function Skeleton({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="skeleton"
      aria-hidden
      className={cn('animate-pulse rounded-md bg-ink/[0.07]', className)}
      {...props}
    />
  );
}

export { Skeleton };
