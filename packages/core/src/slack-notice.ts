/*
 * "Florence wrote to you on Slack" on a request's card. The bot reads only the project channels
 * it opened itself; from them we keep the newest message a person other than the requester
 * wrote. The line shows until the requester opens it from the card or answers in the channel.
 * Thread replies are not read: Slack lists only the messages of the channel itself.
 */

/** One message as Slack's `conversations.history` gives it (the fields we use). */
export interface SlackMessage {
  ts: string;
  user?: string;
  bot_id?: string;
  subtype?: string;
  text?: string;
}

/** Subtypes that are still a person talking; every other subtype is Slack itself or a bot. */
const HUMAN_SUBTYPES = new Set(['file_share', 'thread_broadcast', 'me_message']);

/** A person wrote it: not a bot, not Slack's own "joined the channel" lines. */
export const isHumanSlackMessage = (m: SlackMessage) =>
  !!m.user && !m.bot_id && (!m.subtype || HUMAN_SUBTYPES.has(m.subtype));

/** Slack timestamps are "seconds.microseconds" strings; compares them without losing digits. */
export function compareSlackTs(a: string, b: string): number {
  const [as = '0', au = ''] = a.split('.');
  const [bs = '0', bu = ''] = b.split('.');
  return Number(as) - Number(bs) || Number(au.padEnd(6, '0')) - Number(bu.padEnd(6, '0'));
}
const newest = (a: string | null | undefined, b: string | null | undefined) =>
  !a ? (b ?? null) : !b ? a : compareSlackTs(a, b) >= 0 ? a : b;

export interface SlackChannelRead {
  /** The newest message of any kind: where the next read starts. */
  lastTs: string | null;
  /** The newest message from a person who is not the requester. */
  notice: { ts: string; authorId: string; text: string } | null;
  /** The newest message the requester wrote themselves. */
  requesterLastTs: string | null;
}

/** What a batch of channel messages (any order) says. Bots and join messages are passed over. */
export function readSlackMessages(
  messages: readonly SlackMessage[],
  requesterSlackId: string | null,
): SlackChannelRead {
  const read: SlackChannelRead = { lastTs: null, notice: null, requesterLastTs: null };
  for (const m of messages) {
    if (!m.ts) continue;
    read.lastTs = newest(read.lastTs, m.ts);
    if (!isHumanSlackMessage(m)) continue;
    if (requesterSlackId && m.user === requesterSlackId) {
      read.requesterLastTs = newest(read.requesterLastTs, m.ts);
    } else if (!read.notice || compareSlackTs(m.ts, read.notice.ts) > 0) {
      read.notice = { ts: m.ts, authorId: m.user!, text: (m.text ?? '').trim() };
    }
  }
  return read;
}

/** Adds a newer read to what was stored before; older values stay when the batch has none. */
export function mergeSlackRead(
  stored: {
    lastTs: string | null;
    noticeTs: string | null;
    requesterLastTs: string | null;
  },
  batch: SlackChannelRead,
) {
  const newNotice =
    batch.notice && (!stored.noticeTs || compareSlackTs(batch.notice.ts, stored.noticeTs) > 0)
      ? batch.notice
      : null;
  return {
    lastTs: newest(stored.lastTs, batch.lastTs),
    requesterLastTs: newest(stored.requesterLastTs, batch.requesterLastTs),
    /** Set only when the batch brought a newer message than the stored one. */
    newNotice,
  };
}

/**
 * Whether the card shows the Slack line for this person: there is a message, it is newer than
 * what they opened from the card, and the requester has not written in the channel since.
 */
export function slackNoticeOpen(s: {
  noticeTs?: string | null;
  requesterLastTs?: string | null;
  seenTs?: string | null;
}): boolean {
  if (!s.noticeTs) return false;
  if (s.seenTs && compareSlackTs(s.noticeTs, s.seenTs) <= 0) return false;
  if (s.requesterLastTs && compareSlackTs(s.noticeTs, s.requesterLastTs) <= 0) return false;
  return true;
}

/** The message's own address: "<channel url>/p1733240000123456". */
export function slackPermalink(channelUrl: string, ts: string): string {
  const [seconds = '', micro = ''] = ts.split('.');
  return `${channelUrl.replace(/\/+$/, '')}/p${seconds}${micro.padEnd(6, '0')}`;
}

/**
 * Slack markup as plain words, for the summary: "<@U1>" becomes "@Ana" when we know the name
 * (else "@someone"), links keep their label, channel and group mentions lose the brackets.
 * Email and phone links become the address alone, emoji codes (":rocket:") and the stars around
 * bold words go, so a person reading the text in chat sees words and no markup.
 */
export function plainSlackText(text: string, names: ReadonlyMap<string, string>): string {
  return text
    .replace(/<@([A-Z0-9]+)(?:\|([^>]+))?>/g, (_, id: string, label?: string) => {
      const name = names.get(id) ?? label;
      return `@${name ? name.split(' ')[0] : 'someone'}`;
    })
    .replace(/<#[A-Z0-9]+\|([^>]*)>/g, '#$1')
    .replace(/<!(here|channel|everyone)>/g, '@$1')
    .replace(/<(https?:[^|>]+)\|([^>]+)>/g, '$2')
    .replace(/<(https?:[^>]+)>/g, '$1')
    .replace(/<(?:mailto|tel):[^|>]+\|([^>]+)>/g, '$1')
    .replace(/<(?:mailto|tel):([^>]+)>/g, '$1')
    .replace(/(?<![\w:]):[a-z0-9_+-]*[a-z_][a-z0-9_+-]*:(?::skin-tone-\d:)?(?!\w)/g, '')
    .replace(/(?<![\w*])\*(?=\S)([^*\n]+?)(?<=\S)\*(?![\w*])/g, '$1')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/^ +| +$/gm, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .trim();
}

/** The line on the card before or without a summary: "Florence wrote on Slack". */
export function slackNoticeLine(authorName: string | null, summary: string | null): string {
  if (summary?.trim()) return summary.trim();
  const first = authorName?.trim().split(/\s+/)[0];
  return first ? `${first} wrote on Slack` : 'New message on Slack';
}
