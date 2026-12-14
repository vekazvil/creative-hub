import { describe, expect, it } from 'vitest';

import {
  compareSlackTs,
  mergeSlackRead,
  plainSlackText,
  readSlackMessages,
  slackNoticeLine,
  slackNoticeOpen,
  slackPermalink,
} from './slack-notice';

const REQ = 'U_REQ';

describe('readSlackMessages', () => {
  it('keeps the newest message from a person who is not the requester', () => {
    const read = readSlackMessages(
      [
        { ts: '1733240300.000100', user: 'U_FLO', text: 'Can you confirm the copy?' },
        { ts: '1733240100.000100', user: 'U_NAB', text: 'Draft is up' },
        { ts: '1733240200.000100', user: REQ, text: 'Thanks' },
      ],
      REQ,
    );
    expect(read.notice).toEqual({
      ts: '1733240300.000100',
      authorId: 'U_FLO',
      text: 'Can you confirm the copy?',
    });
    expect(read.requesterLastTs).toBe('1733240200.000100');
    expect(read.lastTs).toBe('1733240300.000100');
  });

  it('passes over bots, joins and Slack’s own messages, but moves the reading point', () => {
    const read = readSlackMessages(
      [
        { ts: '1733240500.000000', subtype: 'channel_join', user: 'U_FLO', text: 'joined' },
        { ts: '1733240400.000000', bot_id: 'B1', user: 'U_BOT', text: 'Brief…' },
        { ts: '1733240300.000000', subtype: 'bot_message', text: 'hello' },
        { ts: '1733240200.000000', subtype: 'file_share', user: 'U_FLO', text: '' },
      ],
      REQ,
    );
    expect(read.notice).toEqual({ ts: '1733240200.000000', authorId: 'U_FLO', text: '' });
    expect(read.lastTs).toBe('1733240500.000000');
  });

  it('is empty for an empty channel', () => {
    expect(readSlackMessages([], REQ)).toEqual({
      lastTs: null,
      notice: null,
      requesterLastTs: null,
    });
  });
});

describe('mergeSlackRead', () => {
  const stored = {
    lastTs: '1733240300.000000',
    noticeTs: '1733240300.000000',
    requesterLastTs: '1733240100.000000',
  };

  it('keeps what was stored when the new batch has nothing newer', () => {
    expect(mergeSlackRead(stored, readSlackMessages([], REQ))).toEqual({
      lastTs: stored.lastTs,
      requesterLastTs: stored.requesterLastTs,
      newNotice: null,
    });
  });

  it('takes a newer message and a newer answer from the requester', () => {
    const merged = mergeSlackRead(
      stored,
      readSlackMessages(
        [
          { ts: '1733240400.000000', user: 'U_FLO', text: 'Any news?' },
          { ts: '1733240500.000000', user: REQ, text: 'Yes' },
        ],
        REQ,
      ),
    );
    expect(merged.newNotice?.ts).toBe('1733240400.000000');
    expect(merged.requesterLastTs).toBe('1733240500.000000');
    expect(merged.lastTs).toBe('1733240500.000000');
  });
});

describe('slackNoticeOpen', () => {
  const noticeTs = '1733240300.000200';

  it('shows a message nobody opened or answered', () => {
    expect(slackNoticeOpen({ noticeTs })).toBe(true);
    expect(slackNoticeOpen({ noticeTs, seenTs: '1733240000.000000' })).toBe(true);
    expect(slackNoticeOpen({})).toBe(false);
  });

  it('hides it once the person opened it from the card', () => {
    expect(slackNoticeOpen({ noticeTs, seenTs: noticeTs })).toBe(false);
    expect(slackNoticeOpen({ noticeTs, seenTs: '1733240999.000000' })).toBe(false);
  });

  it('hides it once the requester answered in the channel', () => {
    expect(slackNoticeOpen({ noticeTs, requesterLastTs: '1733240400.000000' })).toBe(false);
    expect(slackNoticeOpen({ noticeTs, requesterLastTs: '1733240200.000000' })).toBe(true);
  });
});

describe('Slack helpers', () => {
  it('compares timestamps by seconds, then microseconds', () => {
    expect(compareSlackTs('1733240300.000200', '1733240300.000100')).toBeGreaterThan(0);
    expect(compareSlackTs('1733240299.999999', '1733240300.000000')).toBeLessThan(0);
    expect(compareSlackTs('1733240300.000100', '1733240300.000100')).toBe(0);
  });

  it('builds the address of a message', () => {
    expect(slackPermalink('https://vilore.slack.com/archives/C123/', '1733240300.000200')).toBe(
      'https://vilore.slack.com/archives/C123/p1733240300000200',
    );
  });

  it('turns Slack markup into plain words', () => {
    const names = new Map([['U1', 'Ana Ruiz']]);
    expect(
      plainSlackText(
        '<@U1> can you check <https://x.test/a|the file> &amp; tell <@U9>? <!here>',
        names,
      ),
    ).toBe('@Ana can you check the file & tell @someone? @here');
  });

  it('leaves no email markup, emoji codes or bold stars', () => {
    expect(
      plainSlackText(
        ":rocket: *We have something new from Vekaz!*\n*PROJECT:* 01.14 – LC – Crispy\nRequested by Ana (<mailto:ana@x.test|ana@x.test>) · call <tel:+123|+1 23> or <mailto:b@x.test>\nLet's make it shine :sparkles:",
        new Map(),
      ),
    ).toBe(
      "We have something new from Vekaz!\nPROJECT: 01.14 – LC – Crispy\nRequested by Ana (ana@x.test) · call +1 23 or b@x.test\nLet's make it shine",
    );
    expect(plainSlackText('Meet at 10:30:45, ratio 2*3*4, 5 * 6 * 7', new Map())).toBe(
      'Meet at 10:30:45, ratio 2*3*4, 5 * 6 * 7',
    );
  });

  it('writes the card line from the summary, else from the author', () => {
    expect(slackNoticeLine('Florence Delitzsch', 'Florence asks Ana to confirm the copy.')).toBe(
      'Florence asks Ana to confirm the copy.',
    );
    expect(slackNoticeLine('Florence Delitzsch', null)).toBe('Florence wrote on Slack');
    expect(slackNoticeLine(null, null)).toBe('New message on Slack');
  });
});
