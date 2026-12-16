'use client';

import { motion } from 'motion/react';
import { Space_Mono } from 'next/font/google';
import Image from 'next/image';
import {
  useEffect,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from 'react';

import { cn } from '@/lib/utils';

import { AuthLogo } from './auth-logo';

const mono = Space_Mono({ subsets: ['latin'], weight: ['400', '700'], display: 'swap' });

const TZ = 'America/Mexico_City';
const timeFmt = new Intl.DateTimeFormat('en-US', {
  timeZone: TZ,
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
  weekday: 'long',
  month: 'long',
  day: 'numeric',
});

/** The time in Mexico City, ticking every second. Null on the server and while hydrating. */
function useMexicoTime() {
  const seconds = useSyncExternalStore(
    (onChange) => {
      const id = setInterval(onChange, 1000);
      return () => clearInterval(id);
    },
    () => Math.floor(Date.now() / 1000),
    () => null,
  );
  if (seconds == null) return null;
  const parts = Object.fromEntries(
    timeFmt.formatToParts(new Date(seconds * 1000)).map((p) => [p.type, p.value]),
  );
  return {
    hm: `${parts.hour}:${parts.minute}`,
    ss: parts.second,
    weekday: parts.weekday,
    /** "December 7" */
    monthDay: `${parts.month} ${parts.day}`,
    /** "7 December" */
    dayMonth: `${parts.day} ${parts.month}`,
  };
}

/** The sky for the next 24 hours (api/weather), or null when it isn't known. */
function useSky() {
  const [sky, setSky] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    fetch('/api/weather')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { sky?: string | null } | null) => live && setSky(d?.sky ?? null))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  return sky;
}

/**
 * Where a tile sits in the 1440 × 900 design, kept around the centre of the screen. With
 * `keepIn`, a tile at the right edge never runs further off the screen than in the design, so
 * the clock stays readable on narrower screens.
 */
const at = (
  x: number,
  y: number,
  width: number,
  height: number,
  keepIn = false,
): CSSProperties => ({
  left: keepIn
    ? `min(calc(50% + ${x - 720}px), calc(100% - ${1440 - x}px))`
    : `calc(50% + ${x - 720}px)`,
  top: `calc(50% + ${y - 450}px)`,
  width,
  height,
});

const TILE = 'absolute overflow-hidden shadow-[0_4px_4px_rgb(0_0_0/0.25)]';

function Tile({
  style,
  className,
  delay,
  children,
}: {
  style: CSSProperties;
  className?: string;
  delay: number;
  children: ReactNode;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.6 }}
      className={cn(TILE, className)}
      style={style}
    >
      {children}
    </motion.div>
  );
}

function Chip({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        'absolute rounded-[9px] bg-white px-2.5 py-[5.5px] text-[12.24px] leading-none font-bold tracking-[0.06em] whitespace-nowrap text-ink',
        mono.className,
        className,
      )}
    >
      {children}
    </span>
  );
}

/**
 * The sign-in backdrop: a field seen from above, and from 1280 px up the cards around the form
 * (the logo, a map, photos, the weather and the time in Mexico City). Decoration only.
 */
export function AuthBackdrop() {
  const now = useMexicoTime();
  const sky = useSky();

  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      <Image src="/auth/field.jpg" alt="" fill preload sizes="100vw" className="object-cover" />
      <div className="absolute inset-0 bg-black/20" />

      <div className="hidden xl:block">
        <AuthLogo className="absolute top-[44px] left-[58px]" />

        <Tile style={at(418, -65, 400, 300)} className="rounded-[18px]" delay={0.05}>
          {/* The tile photos stay lazy: below 1280 px they are hidden and never load. */}
          <Image src="/auth/farm-map.jpg" alt="" fill sizes="400px" className="object-cover" />
          {/* eslint-disable-next-line @next/next/no-img-element -- a static vector overlay */}
          <img
            alt=""
            src="/auth/route-pins.svg"
            width={400}
            height={300}
            className="absolute inset-0 block"
          />
          <span
            className={cn(
              'absolute top-[150px] left-[168px] text-[12px] tracking-[0.06em] whitespace-nowrap text-white',
              mono.className,
            )}
          >
            YOU’RE HERE
          </span>
          <span
            className={cn(
              'absolute top-[261px] left-[77px] rounded-[8px] bg-ink/70 px-2.5 py-[5px] text-[10px] whitespace-nowrap text-white',
              mono.className,
            )}
          >
            Mexico City · ||||||||||||||| · {now?.hm ?? '--:--'}
          </span>
        </Tile>

        <Tile style={at(51, 322, 237, 256)} className="rounded-[20px]" delay={0.1}>
          <Image src="/auth/jumex.jpg" alt="" fill sizes="237px" className="object-cover" />
          <Chip className="top-[13px] left-[11px]">◐ JUMEX</Chip>
        </Tile>

        <Tile style={at(202, 606, 210, 222)} className="rounded-[18px] bg-sky-strong" delay={0.2}>
          <span className="absolute top-[18px] left-[18px] flex items-center gap-1.5">
            {/* eslint-disable-next-line @next/next/no-img-element -- a 12px icon */}
            <img alt="" src="/auth/weather-icon.svg" width={12} height={12} className="block" />
            <span
              className={cn(
                'text-[11px] leading-none font-bold tracking-[0.1em] text-white',
                mono.className,
              )}
            >
              WEATHER
            </span>
          </span>
          {now && (
            <p className="absolute bottom-[19px] left-[18px] w-[180px] text-[21px] leading-[1.18] font-medium tracking-[-0.01em] text-ink">
              Now <span className="text-white">{now.dayMonth}</span> in{' '}
              <span className="text-white">Mexico City</span>
              {sky && (
                <>
                  {' '}
                  <span className="text-white">{sky}</span> next{' '}
                  <span className="text-white">24 hrs</span>
                </>
              )}
            </p>
          )}
        </Tile>

        <Tile style={at(1012, -94, 320, 362)} className="rounded-[18px]" delay={0.15}>
          <Image
            src="/auth/farmer.jpg"
            alt=""
            width={384}
            height={480}
            sizes="384px"
            className="absolute top-[-24.04%] left-[-9.93%] h-[132.6%] w-[120%] max-w-none"
          />
        </Tile>

        <Tile
          style={at(1203, 328, 250, 226, true)}
          className="rounded-[18px] bg-peach"
          delay={0.25}
        >
          <span
            className={cn(
              'absolute top-[18px] left-[18px] text-[11px] leading-none font-bold tracking-[0.1em] text-ink',
              mono.className,
            )}
          >
            LOCAL TIME
          </span>
          <span className="absolute top-[58px] left-[18px] flex items-baseline whitespace-nowrap text-tangerine">
            <span className="text-[75.6px] leading-[1.2] font-medium tracking-[-0.05em]">
              {now?.hm ?? '--:--'}
            </span>
            <span className={cn('ml-1 text-[16px]', mono.className)}>:{now?.ss ?? '--'}</span>
          </span>
          <span
            className={cn(
              'absolute top-[162px] left-[18px] text-[18px] leading-[1.2] font-bold text-ink uppercase',
              mono.className,
            )}
          >
            {now?.weekday ?? ''}
          </span>
          <span className="absolute top-[188px] left-[18px] text-[13px] leading-[1.2] text-ink">
            {now?.monthDay ?? ''}
          </span>
        </Tile>

        <Tile style={at(937, 607, 319, 310)} className="rounded-[22px]" delay={0.3}>
          <Image src="/auth/la-costena.jpg" alt="" fill sizes="319px" className="object-cover" />
          <Chip className="top-[261px] left-[168px] rounded-[10px] px-[11px] py-1.5 text-[13.5px]">
            ◐ LA COSTEÑA
          </Chip>
        </Tile>
      </div>
    </div>
  );
}
