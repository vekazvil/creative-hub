import { describe, expect, it } from 'vitest';

import { pickFor, SLACK_CLOSINGS, slackChannelName, slackKickoffMessage } from './slack-channel';

describe('slackChannelName', () => {
  it('reads like the Monday item, in Slack’s allowed characters', () => {
    expect(slackChannelName('01.07', 'LC', 'Pizza Expo retractable banner')).toBe(
      'lc-01-07-pizza-expo-retractable-banner',
    );
    expect(slackChannelName('15.2', null, 'Tía Lupita — Hot Sauce!')).toBe(
      '15-2-tia-lupita-hot-sauce',
    );
  });
  it('stays within 80 characters', () => {
    expect(slackChannelName('01.07', 'LC', 'x'.repeat(200)).length).toBeLessThanOrEqual(80);
  });
});

describe('slackKickoffMessage', () => {
  const base = {
    projectLine: '01.07 – LC – Pizza Expo banner',
    typeName: 'Sell sheet',
    brand: 'La Costeña',
    priority: 'Normal',
    requester: { name: 'Pedro Ruiz', email: 'pedro@lacostena.com' },
    involved: { name: 'Florence Diaz', email: 'florence@vilore.com' },
    firstDraft: 'Mon, Dec 8',
    finalFiles: 'Fri, Dec 12',
    objective: 'Sell the new jalapeño line to retailers',
    keyMessage: 'Real heat, real flavor',
    links: [
      {
        emoji: 'clipboard',
        label: 'Monday',
        text: 'Open the item',
        url: 'https://x.monday.com/boards/1/pulses/2',
      },
    ],
    closing: 'May the force be with us :fire:',
  };

  it('leads with who asked and carries the project, dates, summary, links and people', () => {
    const { text } = slackKickoffMessage({ ...base, mention: ['U1'] });
    expect(text.split('\n')[0]).toBe(':rocket: *We have something new from Pedro!*');
    expect(text).toContain('*PROJECT:* 01.07 – LC – Pizza Expo banner');
    expect(text).toContain('Sell sheet · La Costeña · Priority: Normal');
    expect(text).toContain('First draft: Mon, Dec 8 · Final files: Fri, Dec 12');
    expect(text).toContain('*Objective:* Sell the new jalapeño line to retailers');
    expect(text).toContain(
      ':clipboard: Monday: <https://x.monday.com/boards/1/pulses/2|Open the item>',
    );
    expect(text).toContain(
      'Requested by Pedro Ruiz (pedro@lacostena.com) · Person involved: Florence Diaz',
    );
    expect(text).toContain('<@U1>');
    expect(text).toContain('May the force be with us :fire:');
  });

  it('escapes what people typed, so it cannot turn into Slack markup', () => {
    const { text } = slackKickoffMessage({
      ...base,
      projectLine: '01.07 – LC – Chips & <salsa>',
      objective: 'Beat <!channel> & co',
    });
    expect(text).toContain('Chips &amp; &lt;salsa&gt;');
    expect(text).toContain('Beat &lt;!channel&gt; &amp; co');
  });

  it('adds the GIF only when there is one', () => {
    const types = (gifUrl?: string) =>
      slackKickoffMessage({ ...base, gifUrl }).blocks.map((b) => b.type);
    expect(types('https://media.giphy.com/x.gif')).toContain('image');
    expect(types()).not.toContain('image');
  });

  it('falls back to the agent summary and keeps it short', () => {
    const { text } = slackKickoffMessage({
      ...base,
      objective: null,
      keyMessage: null,
      summary: 'x'.repeat(500),
    });
    expect(text).toContain('x'.repeat(10));
    expect(text).not.toContain('x'.repeat(301));
  });
});

describe('pickFor', () => {
  it('always picks the same for the same seed', () => {
    expect(pickFor('abc', SLACK_CLOSINGS)).toBe(pickFor('abc', SLACK_CLOSINGS));
    expect(pickFor('abc', [])).toBeUndefined();
  });
});
