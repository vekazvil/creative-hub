'use client';

import { cn } from '@/lib/utils';

/** An on/off switch: a button with role="switch", Space and Enter toggle it. */
export function Switch({
  checked,
  onCheckedChange,
  disabled,
  className,
  ...props
}: Omit<React.ComponentProps<'button'>, 'onChange' | 'role'> & {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
      className={cn(
        'relative inline-flex h-[31px] w-[51px] shrink-0 items-center rounded-full p-[2px] transition-colors duration-200 ease-(--ease-apple) focus-visible:ring-4 focus-visible:ring-ring/25 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50',
        checked ? 'bg-success' : 'bg-black/[0.12] dark:bg-white/[0.18]',
        className,
      )}
      {...props}
    >
      <span
        aria-hidden
        className={cn(
          'block size-[27px] rounded-full bg-white shadow-[0_3px_8px_rgb(0_0_0/0.15),0_1px_1px_rgb(0_0_0/0.16)] transition-transform duration-200 ease-(--ease-apple)',
          checked ? 'translate-x-5' : 'translate-x-0',
        )}
      />
    </button>
  );
}
