/*
 * Slack channel names: lowercase letters, numbers, hyphens and underscores, up to 80
 * characters, unique in the workspace. Ours read like the Monday item:
 * "01.07 – LC – Pizza Expo retractable banner" → "lc-01-07-pizza-expo-retractable-banner".
 */
export function slackChannelName(projectNumber: string, brandShort: string | null, title: string) {
  const slug = (s: string) =>
    s
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  const name = [brandShort && slug(brandShort), slug(projectNumber), slug(title)]
    .filter(Boolean)
    .join('-');
  return name.slice(0, 80).replace(/-+$/, '') || 'creative-request';
}

/** Closing lines, so the kickoff message is not always the same. */
export const SLACK_CLOSINGS = [
  'May the force be with us :fire:',
  "Let's make it shine :sparkles:",
  'Go team, go :fire:',
  'Let the magic begin :magic_wand:',
  'Coffee is ready, let’s do this :coffee:',
  'Bring it home :trophy:',
];

/** The same request always gets the same pick (a retried post does not change it). */
export function pickFor<T>(seed: string, list: readonly T[]): T | undefined {
  if (!list.length) return undefined;
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return list[h % list.length];
}

const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;
/** Slack reads &, < and > as markup: text people typed is escaped before it goes in. */
export const slackEscape = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const oneLine = (s: string, max: number) => {
  const flat = s.replace(/\s+/g, ' ').trim();
  return slackEscape(flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat);
};

export interface SlackKickoff {
  /** The Monday item name: "01.07 – LC – Pizza Expo banner". */
  projectLine: string;
  typeName: string;
  brand: string | null;
  priority: string | null;
  requester: { name: string | null; email: string };
  /** The person involved in context, when there is one. */
  involved?: { name: string | null; email: string } | null;
  firstDraft: string | null;
  finalFiles: string | null;
  objective?: string | null;
  keyMessage?: string | null;
  /** Used when the brief has neither objective nor key message. */
  summary?: string | null;
  links: { emoji: string; label: string; text: string; url: string }[];
  /** Slack user ids mentioned so they see it (the people who pick the work up). */
  mention?: string[];
  gifUrl?: string | null;
  closing?: string | null;
}

/**
 * The first message in the project channel, as Ana posts them by hand: who asked, a GIF, the
 * project line, what and when, a two-line summary, labelled links, who is involved and a closing
 * line. `text` is the plain fallback for notifications.
 */
export function slackKickoffMessage(p: SlackKickoff): {
  text: string;
  blocks: Record<string, unknown>[];
} {
  const who = slackEscape(p.requester.name ? firstName(p.requester.name) : p.requester.email);
  const headline = `:rocket: *We have something new from ${who}!*`;
  const what = [p.typeName, p.brand, p.priority && `Priority: ${p.priority}`]
    .filter((v): v is string => !!v)
    .map(slackEscape)
    .join(' · ');
  const projectLine = slackEscape(p.projectLine);
  const when = `First draft: ${p.firstDraft ?? 'not set'} · Final files: ${p.finalFiles ?? 'not set'}`;
  const summary = [
    p.objective && `*Objective:* ${oneLine(p.objective, 180)}`,
    p.keyMessage && `*Key message:* ${oneLine(p.keyMessage, 180)}`,
  ].filter(Boolean) as string[];
  if (!summary.length && p.summary) summary.push(oneLine(p.summary, 300));
  const person = (x: { name: string | null; email: string }) =>
    slackEscape(x.name ? `${x.name} (${x.email})` : x.email);
  const people = [
    `Requested by ${person(p.requester)}`,
    p.involved && `Person involved: ${person(p.involved)}`,
  ].filter(Boolean);
  const links = p.links.map((l) => `:${l.emoji}: ${l.label}: <${l.url}|${l.text}>`);
  const mention = p.mention?.length ? p.mention.map((id) => `<@${id}>`).join(' ') : '';
  const section = (text: string) => ({ type: 'section', text: { type: 'mrkdwn', text } });

  const blocks: Record<string, unknown>[] = [section(headline)];
  if (p.gifUrl) blocks.push({ type: 'image', image_url: p.gifUrl, alt_text: 'Celebration GIF' });
  blocks.push(section([`*PROJECT:* ${projectLine}`, what, when].join('\n')));
  if (summary.length) blocks.push(section(summary.map((l) => `> ${l}`).join('\n')));
  if (links.length) blocks.push(section(links.join('\n')));
  blocks.push({
    type: 'context',
    elements: [{ type: 'mrkdwn', text: people.join(' · ') }],
  });
  const tail = [mention && `${mention} this one is for you`, p.closing].filter(Boolean).join('\n');
  if (tail) blocks.push(section(tail));

  const text = [
    headline,
    `*PROJECT:* ${projectLine}`,
    what,
    when,
    ...summary,
    ...links,
    people.join(' · '),
    tail,
  ]
    .filter(Boolean)
    .join('\n');
  return { text, blocks };
}
