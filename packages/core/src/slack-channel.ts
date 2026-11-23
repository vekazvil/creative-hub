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

/** The first message in the project channel: what it is, who asked, when it's due, links. */
export function slackKickoffText(p: {
  projectNumber: string;
  title: string;
  typeName: string;
  brand: string | null;
  requester: string;
  firstDraft: string | null;
  finalFiles: string | null;
  summary?: string | null;
  links: { label: string; url: string }[];
}): string {
  return [
    `*${p.projectNumber} · ${p.title}*`,
    `${p.typeName}${p.brand ? ` for ${p.brand}` : ''}, requested by ${p.requester}.`,
    p.summary ? `\n${p.summary}` : '',
    '',
    `First draft: ${p.firstDraft ?? 'not set'} · Final files: ${p.finalFiles ?? 'not set'}`,
    ...p.links.map((l) => `• <${l.url}|${l.label}>`),
  ]
    .filter((l, i, all) => !(l === '' && all[i - 1] === ''))
    .join('\n');
}
