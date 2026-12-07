'use client';

import { initials } from '@creative-hub/core';
import { useState } from 'react';

import { cn } from '@/lib/utils';

/** Calm background and text pairs for initials; the name picks one, always the same one. */
const TONES = [
  'bg-[#e8f1fc] text-[#0b4f9e] dark:bg-[#0a2a4d] dark:text-[#8cc4ff]',
  'bg-[#e6f4ea] text-[#1b6b33] dark:bg-[#12331c] dark:text-[#7ddc98]',
  'bg-[#fff1df] text-[#8a4b00] dark:bg-[#3a2a12] dark:text-[#ffb35c]',
  'bg-[#f1e8fb] text-[#5b2a91] dark:bg-[#2c1f3d] dark:text-[#c9a3f5]',
  'bg-[#fde8ec] text-[#9b1c3a] dark:bg-[#3d1620] dark:text-[#ff9db3]',
  'bg-[#e3f4f4] text-[#0e5e61] dark:bg-[#0f3133] dark:text-[#7fd6d9]',
];
const toneOf = (name: string) =>
  TONES[[...name].reduce((n, ch) => (n * 31 + ch.codePointAt(0)!) >>> 0, 7) % TONES.length]!;

/**
 * A person as a small round photo, or their initials when there is no photo or it does not
 * load (the photo links from Monday are signed and stop working after a while).
 */
export function PersonAvatar({
  name,
  photoUrl,
  className,
}: {
  name: string;
  photoUrl?: string | null;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const base = cn(
    'inline-flex size-6 shrink-0 items-center justify-center overflow-hidden rounded-full ring-2 ring-card',
    className,
  );
  if (photoUrl && !failed)
    return (
      // A plain img: the link expires, so it must not be cached or optimized on our side.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={photoUrl}
        alt=""
        title={name}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={cn(base, 'object-cover')}
      />
    );
  return (
    <span
      aria-hidden
      title={name}
      className={cn(base, 'text-[10px] leading-none font-semibold', toneOf(name))}
    >
      {initials(name)}
    </span>
  );
}
