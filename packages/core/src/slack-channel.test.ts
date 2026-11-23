import { describe, expect, it } from 'vitest';

import { slackChannelName, slackKickoffText } from './slack-channel';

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

describe('slackKickoffText', () => {
  it('lists what it is, the dates and the links', () => {
    const text = slackKickoffText({
      projectNumber: '01.07',
      title: 'Pizza Expo banner',
      typeName: 'Event, sponsorship or trade show',
      brand: 'La Costeña',
      requester: 'Ana Sanchez',
      firstDraft: 'Mon, Nov 30',
      finalFiles: 'Wed, Dec 9',
      links: [{ label: 'Monday item', url: 'https://x.monday.com/boards/1/pulses/2' }],
    });
    expect(text).toContain('*01.07 · Pizza Expo banner*');
    expect(text).toContain('for La Costeña, requested by Ana Sanchez.');
    expect(text).toContain('• <https://x.monday.com/boards/1/pulses/2|Monday item>');
  });
});
