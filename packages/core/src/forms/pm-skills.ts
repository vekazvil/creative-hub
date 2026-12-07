import type { RequestMode } from '../enums';
import type { RequestFormData, WorkType } from './types';

/*
 * What a good creative project manager checks before a brief goes to the team. Each skill is
 * one thing the PM agent looks at; it asks about it only when the brief leaves it open.
 *
 * To add the client's criteria: add a skill here (or change `ask`). Nothing else changes; the
 * agent reads this list. Budget is the main criterion, so it comes first and its question must
 * be answered before sending.
 */

export interface PmSkill {
  id: string;
  name: string;
  /** What the PM checks, told to the agent. */
  check: string;
  /** How to ask, and what a good answer contains. */
  ask: string;
  /** A question from this skill must be answered before sending ("I don't know yet" counts). */
  blocking?: boolean;
  /** Leave the skill out for this request. Default: always applies. */
  appliesTo?: (type: WorkType, mode: RequestMode, data: RequestFormData) => boolean;
}

export const PM_SKILLS: PmSkill[] = [
  {
    id: 'budget',
    name: 'Budget',
    blocking: true,
    check:
      'Is there a budget, how much, and what it covers: design only, or also printing, production, media, shipping or install. Who pays: which brand or department budget, and is there a PO or cost center.',
    ask: 'Always ask about budget unless the brief already gives the amount AND what it covers AND who pays. If the amount is given, ask only what is missing (what it covers, who pays). Accept "no budget, design only" or "not sure yet" as answers.',
  },
  {
    id: 'deliverables',
    name: 'Deliverables and specs',
    check:
      'The exact list of pieces with sizes, quantities and formats (print or digital, file types), including retailer or vendor specs.',
    ask: 'Ask when sizes, quantities or formats are missing or vague ("some banners", "a few sizes"). Ask for the vendor or retailer spec sheet when something is printed or uploaded to a retailer.',
  },
  {
    id: 'timeline',
    name: 'Timeline',
    check:
      'Dates are realistic: first draft, final files, the date it is used (event, launch, print vendor deadline), and time for review rounds and printing.',
    ask: 'Ask when the date it is used or the print or vendor deadline is missing, or when final files are due on or after the date it is used. Do not ask about dates the brief gives.',
  },
  {
    id: 'approvals',
    name: 'Approvals and stakeholders',
    check:
      'Who outside the creative team has to see it before it goes out: sales, legal, regulatory, the retailer or a partner brand. How many review rounds. Never who approves, owns or does the work inside the creative team: the team assigns that itself.',
    ask: 'Ask when the work goes to a retailer, a partner or an outside audience and the brief names nobody outside the team who must see it first.',
  },
  {
    id: 'claims',
    name: 'Claims and legal',
    check:
      'Product claims, prices, promotions, contests, nutrition or health statements, partner logos and trademarks that need legal or regulatory review.',
    ask: 'Ask only when the brief mentions a claim, price, promotion, giveaway, nutrition statement or another brand. Ask who checks it.',
    appliesTo: (type) => type.id !== 'deck',
  },
  {
    id: 'audience_channel',
    name: 'Audience and channel',
    check:
      'Who exactly sees it and where: retailer, buyer, shopper, consumer, internal team; which store, platform or event.',
    ask: 'Ask when the audience or where it is used is missing or too broad ("everyone", "customers").',
  },
  {
    id: 'language',
    name: 'Language',
    check: 'English, Spanish or bilingual, and who writes or checks the translation.',
    ask: 'Ask when the language is not given, or when it is bilingual and nobody is named for the translation.',
  },
  {
    id: 'assets',
    name: 'Assets and references',
    check:
      'Which product images, logos, copy and earlier work to use, and where they are. Whether new photos or renders are needed.',
    ask: 'Ask when products are shown but no images or references are given, or when the brief says "like last time" without saying which one.',
  },
  {
    id: 'production',
    name: 'Production and delivery',
    check:
      'For printed or physical pieces: who prints or produces, how many, ship-to address and in-hand date.',
    ask: 'Ask only for printed or physical pieces (banners, POS, merch, packaging, badges, print) when the printer, quantity or ship-to is missing.',
    appliesTo: (type) =>
      ['event', 'pos', 'pack', 'merch', 'print', 'ads', 'sell', 'campaign', 'custom'].includes(
        type.id,
      ) || type.budget,
  },
  {
    id: 'success',
    name: 'Success',
    check: 'How they will know it worked: a sales goal, sign-ups, a buyer meeting outcome.',
    ask: 'Ask only when the objective is vague and a measure would change the work. Never more than one question about this.',
  },
];

export function pmSkillsFor(type: WorkType, mode: RequestMode, data: RequestFormData): PmSkill[] {
  return PM_SKILLS.filter((s) => !s.appliesTo || s.appliesTo(type, mode, data));
}
