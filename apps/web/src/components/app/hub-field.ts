/*
 * Form pieces of the new design, as class names: a field with its label above, and the dark and
 * quiet buttons. Used with the plain elements or laid over the shared Input and Button.
 */

export const hubLabel = 'mb-2 block text-[13px] leading-4 font-medium text-ink';

export const hubInput =
  'h-[50px] w-full rounded-[14px] border border-line bg-field px-4 text-[15px] text-foreground shadow-none transition-shadow outline-none placeholder:text-subtle focus-visible:border-line focus-visible:ring-4 focus-visible:ring-ink/10';

/** The main action: a dark pill. */
export const hubButton =
  'h-[50px] shrink-0 rounded-full bg-ink px-[22px] text-[15px] font-medium text-white shadow-none hover:bg-ink/90 focus-visible:ring-4 focus-visible:ring-ink/20';

/** A second action: a quiet pill on white. */
export const hubQuietButton =
  'h-[41px] shrink-0 rounded-full bg-field px-5 text-sm font-medium text-ink shadow-none hover:bg-hairline focus-visible:ring-4 focus-visible:ring-ink/15';

/** A page's title and the line under it. */
export const hubTitle = 'leading-none font-light tracking-[-0.035em] text-ink';
export const hubLead = 'mt-2 max-w-4xl text-lg leading-[1.5] text-subtle';

/** The page itself: as wide as the design, with its parts 24px apart. */
export const hubPage =
  'mx-auto flex w-full max-w-[1192px] flex-col gap-6 px-4 pt-3 pb-16 sm:px-6 lg:px-10';
