import { cn } from '@/lib/utils';

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn('size-8', className)}>
      <defs>
        <linearGradient id="ch-logo" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2f8cff" />
          <stop offset="1" stopColor="#0063d1" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill="url(#ch-logo)" />
      <path d="M11 16h10M16 11v10" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ className, textClassName }: { className?: string; textClassName?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark />
      <span className={cn('text-[17px] font-semibold tracking-tight', textClassName)}>
        Creative Hub
      </span>
    </span>
  );
}

/** Layers of the Creative Powerhouse mark, placed as in the design (140 × 95.66). */
const MARK_PARTS = [
  { src: 'v1', left: 38.26, top: 47.08, width: 7.419, height: 4.769 },
  { src: 'v2', left: 59.42, top: 67.1, width: 12.203, height: 10.234 },
  { src: 'v3', left: 57.63, top: 48.03, width: 11.497, height: 10.386 },
  { src: 'v4', left: 112.9, top: 51.8, width: 3.612, height: 3.298 },
  { src: 'v5', left: 54.03, top: 23.61, width: 9.196, height: 9.272 },
] as const;

/**
 * The Creative Powerhouse logo of the La Costeña in-house agency, as in the design: the mark,
 * a soft texture over it, and the agency line underneath. Fixed size, 140 × 107.
 */
export function PowerhouseLogo({ className }: { className?: string }) {
  const mask = 'url(/brand/powerhouse-mask.svg)';
  return (
    <span
      role="img"
      aria-label="Creative Powerhouse, La Costeña USA in-house agency"
      className={cn('relative block h-[107px] w-[140px] shrink-0', className)}
    >
      {/* eslint-disable @next/next/no-img-element -- small static layers, no optimisation needed */}
      <img
        alt=""
        src="/brand/powerhouse-group.svg"
        width={140}
        height={95.655}
        className="absolute top-0 left-0 block max-w-none"
      />
      <img
        alt=""
        src="/brand/powerhouse-shape.svg"
        width={140}
        height={95.655}
        className="absolute top-0 left-0 block max-w-none"
      />
      {MARK_PARTS.map((p) => (
        <img
          key={p.src}
          alt=""
          src={`/brand/powerhouse-${p.src}.svg`}
          className="absolute block max-w-none"
          style={{ left: p.left, top: p.top, width: p.width, height: p.height }}
        />
      ))}
      <span
        aria-hidden
        className="absolute top-0 left-0 block h-[95.655px] w-[140px] overflow-hidden mix-blend-soft-light"
        style={{
          maskImage: mask,
          WebkitMaskImage: mask,
          maskSize: '140px 95.655px',
          WebkitMaskSize: '140px 95.655px',
          maskRepeat: 'no-repeat',
          WebkitMaskRepeat: 'no-repeat',
        }}
      >
        <img
          alt=""
          src="/brand/powerhouse-texture.png"
          className="absolute left-0 block h-[198.847px] w-[140.348px] max-w-none object-cover"
          style={{ top: -75.02 }}
        />
      </span>
      {/* eslint-enable @next/next/no-img-element */}
      <span
        aria-hidden
        className="absolute top-[101.04px] left-[21.18px] text-[5.277px] leading-none font-semibold whitespace-nowrap text-[#1d1d1f]"
      >
        LA COSTEÑA USA® INHOUSE AGENCY
      </span>
    </span>
  );
}
