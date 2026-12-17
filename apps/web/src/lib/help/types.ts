/*
 * The shapes of the Help pages. Plain data, so the server can pick what a person may see and hand
 * only that to the browser: a guide for another role never leaves the server.
 */

/** Who a piece of help is written for. Approver is not a kind of account: it is being on the list. */
export type HelpAudience = 'guest' | 'employee' | 'approver' | 'admin';

/** A screenshot, as Next.js imports an image file. */
export interface HelpShot {
  src: string;
  width: number;
  height: number;
  blurDataURL?: string;
  alt: string;
}

/** One thing to look at or click on a screen. `x` and `y` place it on the screenshot, in percent. */
export interface HelpPoint {
  title: string;
  text: string;
  x?: number;
  y?: number;
}

/** Two answers side by side, e.g. approve and don't approve. */
export interface HelpLane {
  tag: string;
  title: string;
  text: string;
  tone: 'sky' | 'peach';
}

export interface HelpStep {
  title: string;
  lead: string;
  shot?: HelpShot;
  points: HelpPoint[];
  lanes?: HelpLane[];
  /** A line under the points: a tip or a rule worth remembering. */
  note?: string;
  /** The real page of this step, to try it right away. */
  tryIt?: { label: string; href: string };
}

export type HelpTone = 'sky' | 'peach' | 'white' | 'pine' | 'plum';

export interface HelpGuide {
  slug: string;
  audience: HelpAudience;
  title: string;
  lead: string;
  /** About how long it takes to go through. */
  minutes: number;
  tone: HelpTone;
  icon:
    | 'send'
    | 'compass'
    | 'list'
    | 'chat'
    | 'link'
    | 'check'
    | 'users'
    | 'key'
    | 'at'
    | 'shirt'
    | 'star'
    | 'shield';
  steps: HelpStep[];
  /** Where to go when the guide is done. */
  done: { text: string; label: string; href: string };
}

export interface HelpQuestion {
  question: string;
  options: string[];
  /** Index of the right option. */
  answer: number;
  why: string;
}

export interface HelpFaq {
  question: string;
  answer: string;
}

export interface HelpVideo {
  title: string;
  text: string;
  url: string;
}

export interface HelpScenario {
  name: string;
  setup: string;
  /** One value per field of the practice brief, in the order of `PRACTICE_FIELDS`. */
  values: string[];
}

/** A group of guides on the Help page, e.g. the ones for approvers. */
export interface HelpGroup {
  audience: HelpAudience;
  title: string;
  lead: string;
  guides: HelpGuide[];
}

/** Everything one person's Help page shows. */
export interface HelpPack {
  /** How the page names the reader: "Employee", "Admin", "Guest". */
  role: string;
  /** Where the Help pages live for this reader, e.g. `/help` or `/l/<token>/help`. */
  base: string;
  groups: HelpGroup[];
  quiz: HelpQuestion[];
  faqs: HelpFaq[];
  videos: HelpVideo[];
  practice: { fields: string[]; scenarios: HelpScenario[] } | null;
  /** Whether an admin reads this: their urgent requests do not wait for approval. */
  admin: boolean;
  /** Where to ask a person for help, when there is such a place for this reader. */
  contact?: { label: string; href: string };
}
