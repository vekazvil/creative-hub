import { describe, expect, it } from 'vitest';

import { lookupIds, normalizeEmail, statusInstructions, type RequestStatusFacts } from './status';

const facts: RequestStatusFacts = {
  title: 'Sales Kickoff badges',
  type: 'Event badges',
  status: 'submitted',
  sentOn: '2026-11-22',
  projectNumber: '01.03',
  firstDraftOn: '2026-12-10',
  finalFilesOn: null,
  onMonday: true,
};

describe('normalizeEmail', () => {
  it('trims, lower-cases and rejects non-emails', () => {
    expect(normalizeEmail('  Ana@Vilore.com ')).toBe('ana@vilore.com');
    expect(normalizeEmail('ana@vilore')).toBeNull();
    expect(normalizeEmail('not an email')).toBeNull();
  });
});

describe('statusInstructions', () => {
  it('lists only known facts and tells the assistant not to guess', () => {
    const text = statusInstructions({
      requesterEmail: 'ana@vilore.com',
      today: '2026-11-23',
      requests: [facts],
    });
    expect(text).toContain('"Sales Kickoff badges" (Event badges)');
    expect(text).toContain('project number: 01.03');
    expect(text).toContain('first draft due: Thu, Dec 10, 2026');
    expect(text).toContain("on the creative team's board: yes");
    expect(text).not.toContain('final files due');
    expect(text).toContain('Never guess progress');
  });

  it('says so when there are no requests', () => {
    const text = statusInstructions({
      requesterEmail: 'x@y.com',
      today: '2026-11-23',
      requests: [],
    });
    expect(text).toContain('Their requests, newest first:\n- none');
  });
});

describe('statusInstructions for one request', () => {
  it('treats unnamed questions as about that request', () => {
    const text = statusInstructions({
      requesterEmail: 'ana@vilore.com',
      today: '2026-11-26',
      requests: [
        {
          title: 'test',
          type: 'Sell sheet',
          status: 'submitted',
          sentOn: '2026-11-25',
          projectNumber: '01.06',
          firstDraftOn: null,
          finalFilesOn: null,
          onMonday: true,
        },
      ],
      single: true,
    });
    expect(text).toContain('This chat belongs to that request');
    expect(text).toContain('The request:\n1. "test" (Sell sheet)');
    expect(text).not.toContain('Their requests, newest first');
  });
});

describe('looking up other requests from a request chat', () => {
  const current: RequestStatusFacts = { ...facts, title: 'test', projectNumber: '01.06' };
  it('lists the other requests by name only until they are looked up', () => {
    const text = statusInstructions({
      requesterEmail: 'ana@vilore.com',
      today: '2026-11-26',
      requests: [current],
      single: true,
      others: [
        {
          title: '234',
          projectNumber: '01.05',
          type: 'Sell sheet',
          status: 'approved',
          sentOn: '2026-11-23',
        },
      ],
    });
    expect(text).toContain('Their other requests, newest first:\n1. "234" (01.05), Sell sheet');
    expect(text).toContain('put the numbers of the requests you need in `lookup`');
    expect(text).not.toContain('Details of the other requests');
  });
  it('adds the details of the looked-up ones', () => {
    const text = statusInstructions({
      requesterEmail: 'ana@vilore.com',
      today: '2026-11-26',
      requests: [current],
      single: true,
      lookedUp: [{ ...facts, title: '234', projectNumber: '01.05' }],
    });
    expect(text).toContain('Details of the other requests you asked for:\n1. "234"');
  });
  it('turns list numbers into ids', () => {
    expect(lookupIds([2, 2, 9, 1], ['a', 'b'])).toEqual(['b', 'a']);
  });
});
