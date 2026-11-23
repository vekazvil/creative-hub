import { describe, expect, it } from 'vitest';

import { normalizeEmail, statusInstructions, type RequestStatusFacts } from './status';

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
