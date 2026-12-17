import { cn } from '@/lib/utils';

/**
 * The icons of the design, as drawn there (files in /public/icons). Each is used as a mask so it
 * takes the text colour of where it sits: the same file serves a dark and a light state.
 * Width and height are the drawing's own size; `box` is the square it is centred in.
 */
const ICONS = {
  home: [15.1, 15.1],
  chat: [15.86, 15.86],
  list: [13.6, 16.6],
  link: [16.52, 16.5],
  users: [16.6, 15.1],
  search: [12.27, 12.27],
  bell: [15.1, 16.6],
  plus: [13.47, 13.47],
  arrow: [10.75, 9.5],
  'arrow-lg': [12.5, 11],
  'arrow-button': [15, 15],
  spark: [11.18, 11.18],
  'spark-lg': [18, 18],
  doc: [13.8, 16.8],
  flag: [11.55, 14.55],
  heart: [12.3, 12.27],
  'arrow-up': [12.5, 12.5],
  'plus-sm': [11.33, 11.33],
  'link-lg': [16.72, 16.7],
  external: [13.8, 13.8],
  copy: [12.43, 12.43],
  'chev-down': [10, 6],
  pencil: [10.55, 10.55],
  trash: [11.8, 11.8],
  chev: [5.8, 9.8],
  'chev-lg': [6.8, 10.8],
  'search-lg': [13.8, 13.8],
  filters: [13.8, 9.8],
  rows: [13.8, 9.8],
  calendar: [13.8, 14.47],
  gantt: [12.47, 11.13],
  help: [16.6, 16.6],
} as const;

export type HubIconName = keyof typeof ICONS;

export function HubIcon({
  name,
  box = 18,
  className,
}: {
  name: HubIconName;
  box?: number;
  className?: string;
}) {
  const [w, h] = ICONS[name];
  const url = `url(/icons/${name}.svg)`;
  return (
    <span
      aria-hidden
      className={cn('inline-flex shrink-0 items-center justify-center', className)}
      style={{ width: box, height: box }}
    >
      <span
        className="block bg-current"
        style={{
          width: w,
          height: h,
          maskImage: url,
          WebkitMaskImage: url,
          maskSize: '100% 100%',
          WebkitMaskSize: '100% 100%',
          maskRepeat: 'no-repeat',
          WebkitMaskRepeat: 'no-repeat',
        }}
      />
    </span>
  );
}
