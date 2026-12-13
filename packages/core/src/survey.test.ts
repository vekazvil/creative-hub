import { describe, expect, it } from 'vitest';

import { surveyAnsweredNotifications, surveyRequestedNotification } from './notifications';
import {
  surveyAnswerSchema,
  surveyEmail,
  surveyStats,
  surveyStatsByGroup,
  surveyStatsByMonth,
  surveyUpdateHtml,
} from './survey';

const row = (sentAt: string | null, scores?: [number, number], group = 'Sell sheet') => ({
  sentAt,
  answeredAt: scores ? '2026-12-20T10:00:00Z' : null,
  delivered: scores?.[0] ?? null,
  ease: scores?.[1] ?? null,
  group,
});

describe('close survey', () => {
  it('accepts scores from 1 to 5 only', () => {
    expect(surveyAnswerSchema.parse({ delivered: 5, ease: 4 })).toEqual({
      delivered: 5,
      ease: 4,
      improve: '',
    });
    expect(surveyAnswerSchema.safeParse({ delivered: 0, ease: 4 }).success).toBe(false);
    expect(surveyAnswerSchema.safeParse({ delivered: 3, ease: 6 }).success).toBe(false);
    expect(surveyAnswerSchema.safeParse({ delivered: 3.5, ease: 4 }).success).toBe(false);
  });

  it('writes the email with the link and the first name', () => {
    const mail = surveyEmail({
      to: { name: 'Pedro Ruiz', email: 'pedro@vilore.com' },
      title: 'Holiday banner',
      link: 'https://hub.example/s/abc',
    });
    expect(mail.to).toBe('pedro@vilore.com');
    expect(mail.subject).toBe('How did it go? Holiday banner');
    expect(mail.text).toContain('Hi Pedro,');
    expect(mail.text).toContain('https://hub.example/s/abc');
  });

  it('escapes what people wrote in the Monday update', () => {
    const html = surveyUpdateHtml({
      from: 'Pedro <pedro@vilore.com>',
      answer: { delivered: 4, ease: 5, improve: 'Faster <first> draft & fewer rounds' },
    });
    expect(html).toContain('<strong>4/5</strong>');
    expect(html).toContain('Pedro &lt;pedro@vilore.com&gt;');
    expect(html).toContain('Faster &lt;first&gt; draft &amp; fewer rounds');
    expect(
      surveyUpdateHtml({ from: 'P', answer: { delivered: 4, ease: 5, improve: '' } }),
    ).not.toContain('One thing');
  });

  it('rolls answers up: averages, response rate, by month and by type', () => {
    const rows = [
      row('2026-12-18T10:00:00Z', [5, 4]),
      row('2026-12-19T10:00:00Z', [4, 3], 'Video'),
      row('2026-12-19T10:00:00Z'),
      row('2026-11-02T10:00:00Z', [2, 2]),
      row(null),
    ];
    expect(surveyStats(rows)).toEqual({
      sent: 4,
      answered: 3,
      responseRate: 0.75,
      delivered: 3.7,
      ease: 3,
    });
    expect(surveyStats([])).toEqual({
      sent: 0,
      answered: 0,
      responseRate: null,
      delivered: null,
      ease: null,
    });
    expect(surveyStatsByMonth(rows).map((m) => [m.month, m.sent, m.delivered])).toEqual([
      ['2026-12', 3, 4.5],
      ['2026-11', 1, 2],
    ]);
    expect(surveyStatsByGroup(rows).map((g) => [g.group, g.answered])).toEqual([
      ['Sell sheet', 2],
      ['Video', 1],
    ]);
  });

  it('tells the requester in the app, and the admins when it is answered', () => {
    const asked = surveyRequestedNotification({
      email: 'Pedro@Vilore.com',
      requestId: 'r1',
      title: 'Holiday banner',
      token: 'abc',
    });
    expect(asked).toMatchObject({
      recipientEmail: 'pedro@vilore.com',
      kind: 'survey.requested',
      body: 'Holiday banner',
      href: '/s/abc',
    });
    const answered = surveyAnsweredNotifications({
      adminEmails: ['ana@vilore.com', 'ANA@vilore.com', 'pedro@vilore.com'],
      requestId: 'r1',
      title: 'Holiday banner',
      from: 'pedro@vilore.com',
      delivered: 4,
      ease: 5,
    });
    // Each admin once, and not the admin who answered their own survey.
    expect(answered.map((n) => n.recipientEmail)).toEqual(['ana@vilore.com']);
    expect(answered[0]).toMatchObject({
      title: 'Feedback on Holiday banner',
      body: 'Delivered what was needed 4/5 · Easy to work with 5/5',
      href: '/project-feedback',
    });
  });
});
