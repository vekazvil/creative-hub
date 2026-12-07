import { describe, expect, it } from 'vitest';

import { digestTranscript, slackDigestLines } from './slack-digest';

describe('slack digest', () => {
  it('writes the messages with who and when (Texas time)', () => {
    const text = digestTranscript([
      { ts: '1796652300.000100', author: 'Florence', text: 'Copy is approved' },
    ]);
    expect(text).toMatch(/^\[Dec \d+, \d{2}:\d{2}\] Florence: Copy is approved$/);
  });

  it('gives the assistants the summary and what is open', () => {
    expect(slackDigestLines({ summary: null, open: [] })).toEqual([]);
    expect(slackDigestLines({ summary: 'Copy approved.', open: ['Ana to send the logo'] })).toEqual(
      ['Slack conversation so far: Copy approved.', 'Still open on Slack: Ana to send the logo'],
    );
  });
});
