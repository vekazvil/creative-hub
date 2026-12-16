import { cn } from '@/lib/utils';

const W = 248.606;
const H = 169.861;

/** Small layers of the mark, placed as in the sign-in design. */
const PARTS = [
  { src: 'v1', left: 67.93, top: 83.6, width: 13.175, height: 8.468 },
  { src: 'v2', left: 105.51, top: 119.16, width: 21.67, height: 18.173 },
  { src: 'v3', left: 102.34, top: 85.29, width: 20.417, height: 18.443 },
  { src: 'v4', left: 200.48, top: 91.98, width: 6.414, height: 5.856 },
  { src: 'v5', left: 95.94, top: 41.92, width: 16.329, height: 16.464 },
] as const;

/**
 * The Creative Powerhouse logo of the sign-in screens: the mark of the sidebar logo at 248 px,
 * on a white cut-out so it reads on the photo, with the agency line in white. Fixed size,
 * 249 × 191; scale the wrapper to make it smaller.
 */
export function AuthLogo({ className }: { className?: string }) {
  const mask = 'url(/auth/logo-mask.svg)';
  return (
    <span
      role="img"
      aria-label="Creative Powerhouse, La Costeña USA in-house agency"
      className={cn('relative block h-[191px] w-[249px] shrink-0', className)}
    >
      {/* eslint-disable @next/next/no-img-element -- small static layers, no optimisation needed */}
      {['backdrop', 'group', 'shape'].map((layer) => (
        <img
          key={layer}
          alt=""
          src={`/auth/logo-${layer}.svg`}
          width={W}
          height={H}
          className="absolute top-0 left-0 block max-w-none"
        />
      ))}
      {PARTS.map((p) => (
        <img
          key={p.src}
          alt=""
          src={`/auth/logo-${p.src}.svg`}
          className="absolute block max-w-none"
          style={{ left: p.left, top: p.top, width: p.width, height: p.height }}
        />
      ))}
      {/* The blend sits on the masked layer: a mask isolates its content, so a blend on the
          image inside would mix with nothing and show the texture raw. */}
      <span
        aria-hidden
        className="absolute top-0 left-0 block overflow-hidden mix-blend-soft-light"
        style={{
          width: W,
          height: H,
          maskImage: mask,
          WebkitMaskImage: mask,
          maskSize: `${W}px ${H}px`,
          WebkitMaskSize: `${W}px ${H}px`,
          maskRepeat: 'no-repeat',
          WebkitMaskRepeat: 'no-repeat',
        }}
      >
        <img
          alt=""
          src="/auth/logo-texture.png"
          className="absolute left-0 block h-[353.104px] w-[249.224px] max-w-none object-cover"
          style={{ top: -133.212 }}
        />
      </span>
      {/* eslint-enable @next/next/no-img-element */}
      <span
        aria-hidden
        className="absolute top-[179.43px] left-[37.6px] text-[9.371px] leading-none font-semibold whitespace-nowrap text-white"
      >
        LA COSTEÑA USA® INHOUSE AGENCY
      </span>
    </span>
  );
}
