import type { HelpAudience, HelpGuide, HelpPack } from './types';

/** A guide as the Help page lists it: no screenshots, just what the card and the search need. */
export interface HelpCard {
  id: string;
  slug: string;
  audience: HelpAudience;
  title: string;
  lead: string;
  minutes: number;
  tone: HelpGuide['tone'];
  icon: HelpGuide['icon'];
  /** Each step's title and all its words, lower-cased, for the search. */
  steps: { title: string; words: string }[];
}

export interface HelpCardGroup {
  audience: HelpAudience;
  title: string;
  lead: string;
  cards: HelpCard[];
}

export function helpCards(pack: HelpPack): HelpCardGroup[] {
  return pack.groups.map((group) => ({
    audience: group.audience,
    title: group.title,
    lead: group.lead,
    cards: group.guides.map((g) => ({
      id: `${g.audience}:${g.slug}`,
      slug: g.slug,
      audience: g.audience,
      title: g.title,
      lead: g.lead,
      minutes: g.minutes,
      tone: g.tone,
      icon: g.icon,
      steps: g.steps.map((s) => ({
        title: s.title,
        words: [s.title, s.lead, s.note ?? '', ...s.points.flatMap((p) => [p.title, p.text])]
          .join(' ')
          .toLowerCase(),
      })),
    })),
  }));
}
