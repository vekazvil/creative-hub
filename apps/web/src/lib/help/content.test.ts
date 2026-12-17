import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const { accountHelp, findGuide, guestHelp } = await import('./content');

const slugs = (pack: ReturnType<typeof accountHelp>) =>
  pack.groups.flatMap((g) => g.guides.map((guide) => `${guide.audience}:${guide.slug}`));
const everything = (pack: ReturnType<typeof accountHelp>) => JSON.stringify(pack);

describe('help by role', () => {
  const employee = accountHelp({ admin: false, approver: false });
  const approver = accountHelp({ admin: false, approver: true });
  const admin = accountHelp({ admin: true, approver: true });
  const guest = guestHelp('abc123');

  it('gives an employee only the employee guides', () => {
    expect(slugs(employee).every((s) => s.startsWith('employee:'))).toBe(true);
    expect(findGuide(employee, 'admin-people')).toBeUndefined();
    expect(findGuide(employee, 'approve-urgent-requests')).toBeUndefined();
  });

  it('says nothing to an employee about what admins and approvers do', () => {
    const text = everything(employee);
    for (const word of ['Email domains', 'Merch items', 'Sync with Monday', 'Accounts and roles'])
      expect(text).not.toContain(word);
    expect(text).not.toContain('skips');
    expect(employee.quiz.some((q) => q.question.includes('admin'))).toBe(false);
  });

  it('adds the approver guide only for approvers', () => {
    expect(slugs(approver)).toContain('approver:approve-urgent-requests');
    expect(slugs(approver).some((s) => s.startsWith('admin:'))).toBe(false);
  });

  it('gives an admin everything an account can have', () => {
    expect(findGuide(admin, 'admin-people')).toBeDefined();
    expect(findGuide(admin, 'send-a-request')?.guide.audience).toBe('employee');
  });

  it('gives a guest only the guest guides, on their own link', () => {
    expect(slugs(guest).every((s) => s.startsWith('guest:'))).toBe(true);
    const text = everything(guest);
    for (const word of ['My requests', 'Public links', 'Email domains', 'loom.com', 'slack.com'])
      expect(text).not.toContain(word);
    expect(text).not.toContain('{base}');
    expect(findGuide(guest, 'send-a-request')?.guide.done.href).toBe('/l/abc123/forms');
  });

  it('places every marker on the picture', () => {
    for (const pack of [admin, guest])
      for (const guide of pack.groups.flatMap((g) => g.guides))
        for (const step of guide.steps)
          for (const point of step.points) {
            if (point.x === undefined) continue;
            expect(step.shot, `${guide.slug} / ${step.title}`).toBeDefined();
            expect(point.x).toBeGreaterThanOrEqual(0);
            expect(point.x).toBeLessThanOrEqual(100);
            expect(point.y).toBeGreaterThanOrEqual(0);
            expect(point.y).toBeLessThanOrEqual(100);
          }
  });
});
