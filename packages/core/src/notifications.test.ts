import { describe, expect, it } from 'vitest';

import {
  matchPerson,
  newAssignments,
  notificationsFor,
  teamChanges,
  workAssignedNotification,
  type RequestAudience,
  type RequestEvent,
  type TeamState,
} from './notifications';

const audience = (over: Partial<RequestAudience> = {}): RequestAudience => ({
  requestId: 'r1',
  title: 'Holiday banners',
  requesterEmail: 'lucia@example.com',
  requesterName: 'Lucia Gomez',
  involvedEmail: 'pedro@example.com',
  linkOwnerEmail: null,
  approverEmails: ['ana@example.com'],
  adminEmails: ['admin@example.com'],
  actorEmail: null,
  ...over,
});

const to = (event: RequestEvent, over: Partial<RequestAudience> = {}) =>
  notificationsFor(event, audience(over)).map((n) => n.recipientEmail);

describe('notificationsFor', () => {
  it('tells the people on the item about changes there, never the author of a comment', () => {
    const itemPeople = [
      { email: 'flor@example.com', name: 'Florence Ruiz' },
      { email: 'lucia@example.com', name: 'Lucia Gomez' },
    ];
    const at = '2026-12-10T10:00:00.000Z';
    expect(
      to({ kind: 'team.updated', at, changes: ['Priority: Medium → High'] }, { itemPeople }),
    ).toEqual(['lucia@example.com', 'pedro@example.com', 'flor@example.com']);
    const comment = { id: 'c1', author: 'Florence Ruiz', text: 'Draft is up' };
    expect(to({ kind: 'team.comment', comment }, { itemPeople })).toEqual(['lucia@example.com']);
    const [one] = notificationsFor(
      { kind: 'team.updated', at, changes: ['Priority: Medium → High'] },
      audience(),
    );
    expect(one!.title).toBe('Holiday banners: Priority: Medium → High');
    const [many] = notificationsFor(
      { kind: 'team.updated', at, changes: ['a', 'b', 'c', 'd', 'e', 'f'] },
      audience(),
    );
    expect(many).toMatchObject({
      title: '6 changes on Holiday banners',
      body: 'a · b · c · d · 2 more',
    });
  });

  it('names the right people for each kind', () => {
    const at = '2026-12-10T10:00:00.000Z';
    expect(to({ kind: 'request.sent' }, { linkOwnerEmail: 'owner@example.com' })).toEqual([
      'pedro@example.com',
      'owner@example.com',
    ]);
    expect(to({ kind: 'approval.needed', workingDays: 3 })).toEqual(['ana@example.com']);
    expect(to({ kind: 'request.approved', briefVersion: 1 })).toEqual([
      'lucia@example.com',
      'pedro@example.com',
    ]);
    expect(to({ kind: 'request.rejected', briefVersion: 1, comment: 'Too soon' })).toEqual([
      'lucia@example.com',
      'pedro@example.com',
    ]);
    expect(to({ kind: 'project.created', projectNumber: 'LC-0101' })).toEqual([
      'lucia@example.com',
    ]);
    expect(to({ kind: 'project.failed', jobId: 'j1' })).toEqual(['admin@example.com']);
    expect(to({ kind: 'team.draft_ready', at, statusLabel: 'For feedback' })).toEqual([
      'lucia@example.com',
      'pedro@example.com',
    ]);
    expect(to({ kind: 'team.waiting_on_you', at, statusLabel: 'Missing info' })).toEqual([
      'lucia@example.com',
    ]);
    expect(to({ kind: 'team.delivered', at, statusLabel: 'Done' })).toEqual([
      'lucia@example.com',
      'pedro@example.com',
    ]);
    expect(to({ kind: 'team.on_hold', at, statusLabel: null })).toEqual(['lucia@example.com']);
    expect(to({ kind: 'team.cancelled', at, statusLabel: null })).toEqual(['lucia@example.com']);
    expect(
      to({ kind: 'team.comment', comment: { id: 'c1', author: 'Ana Ruiz', text: 'Hi' } }),
    ).toEqual(['lucia@example.com']);
  });

  it('asks the admins to approve when no approvers are named, and nobody without either', () => {
    const e: RequestEvent = { kind: 'approval.needed', workingDays: 2 };
    expect(to(e, { approverEmails: [] })).toEqual(['admin@example.com']);
    expect(to(e, { approverEmails: [], adminEmails: [] })).toEqual([]);
  });

  it('never tells someone about what they did themselves', () => {
    expect(
      to({ kind: 'request.approved', briefVersion: 1 }, { actorEmail: 'Lucia@Example.com' }),
    ).toEqual(['pedro@example.com']);
    expect(to({ kind: 'request.sent' }, { actorEmail: 'pedro@example.com' })).toEqual([]);
  });

  it('tells each person once, as the first role naming them', () => {
    const rows = notificationsFor(
      { kind: 'request.approved', briefVersion: 1 },
      audience({ involvedEmail: 'LUCIA@example.com' }),
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]!.title).toBe('Your request was approved');
  });

  it('skips the public-link guest', () => {
    expect(
      to(
        { kind: 'project.created', projectNumber: null },
        { requesterEmail: 'guest@public-link.local' },
      ),
    ).toEqual([]);
  });

  it('words it for the requester and for the person involved', () => {
    const [own, other] = notificationsFor(
      { kind: 'request.rejected', briefVersion: 2, comment: 'Needs 5 working days' },
      audience(),
    );
    expect(own).toMatchObject({
      title: 'Your request was not approved',
      body: 'Needs 5 working days',
      href: '/requests/r1',
      dedupeKey: 'request.rejected:2',
      data: { comment: 'Needs 5 working days' },
    });
    expect(other!.title).toBe('Holiday banners was not approved');
    const [approval] = notificationsFor(
      { kind: 'approval.needed', workingDays: 1 },
      audience({ title: '' }),
    );
    expect(approval).toMatchObject({
      body: 'Creative request, due in 1 working day',
      href: '/approvals',
    });
  });

  it('does not tell the requester about their own comment on the item', () => {
    expect(
      to({ kind: 'team.comment', comment: { id: 'c1', author: 'lucia gomez', text: 'Ok' } }),
    ).toEqual([]);
  });

  it('keys each event so a retry writes it once', () => {
    const at = '2026-12-10T10:00:00.000Z';
    const key = (e: RequestEvent) => notificationsFor(e, audience())[0]!.dedupeKey;
    expect(key({ kind: 'project.created', projectNumber: 'X' })).toBe('project.created');
    expect(key({ kind: 'project.failed', jobId: 'j9' })).toBe('project.failed:j9');
    expect(key({ kind: 'team.on_hold', at, statusLabel: null })).toBe(`team.on_hold:${at}`);
    expect(key({ kind: 'team.comment', comment: { id: 'c7', author: 'Ana', text: 'x' } })).toBe(
      'team.comment:c7',
    );
  });
});

const state = (over: Partial<TeamState> = {}): TeamState => ({
  phase: 'production',
  statusLabel: 'Working on it',
  lastComment: null,
  ...over,
});
const kinds = (prev: TeamState | null, next: TeamState) =>
  teamChanges(prev, next, 'now').map((e) => e.kind);

describe('teamChanges', () => {
  it('tells nobody on the first read of an item', () => {
    expect(
      kinds(null, state({ phase: 'delivered', lastComment: { id: 'c', author: 'A', text: 't' } })),
    ).toEqual([]);
  });

  it('tells about a draft ready, and again in the next revision round', () => {
    const feedback = state({ phase: 'waiting_on_you', statusLabel: 'For feedback' });
    const review = state({ phase: 'waiting_on_you', statusLabel: 'Requester review' });
    const changes = state({ phase: 'waiting_on_you', statusLabel: 'Needs changes' });
    expect(kinds(state(), feedback)).toEqual(['team.draft_ready']);
    expect(kinds(feedback, review)).toEqual([]);
    expect(kinds(review, changes)).toEqual(['team.waiting_on_you']);
    expect(kinds(changes, feedback)).toEqual(['team.draft_ready']);
    expect(kinds(feedback, state())).toEqual(['team.status_changed']);
    expect(kinds(state(), feedback)).toEqual(['team.draft_ready']);
  });

  it('tells about delivered, on hold and cancelled once', () => {
    const done = state({ phase: 'delivered', statusLabel: 'Done' });
    expect(kinds(state(), done)).toEqual(['team.delivered']);
    expect(kinds(done, done)).toEqual([]);
    expect(kinds(state(), state({ phase: 'on_hold' }))).toEqual(['team.on_hold']);
    expect(kinds(state(), state({ phase: 'cancelled' }))).toEqual(['team.cancelled']);
    expect(kinds(state(), state({ phase: 'review' }))).toEqual([]);
  });

  it('tells nobody when the stored state is more than a day old', () => {
    const at = '2026-12-10T12:00:00.000Z';
    const done = state({ phase: 'delivered', lastComment: { id: 'c9', author: 'A', text: 't' } });
    expect(teamChanges({ ...state(), syncedAt: '2026-11-20T12:00:00.000Z' }, done, at)).toEqual([]);
    expect(
      teamChanges({ ...state(), syncedAt: '2026-12-10T11:55:00.000Z' }, done, at).map(
        (e) => e.kind,
      ),
    ).toEqual(['team.delivered', 'team.comment']);
  });

  it('tells about any other new status once, with its label', () => {
    const planning = state({ phase: 'planning', statusLabel: 'Planning' });
    const progress = state({ phase: 'planning', statusLabel: 'In Progress' });
    expect(teamChanges(planning, progress, 'now')).toEqual([
      { kind: 'team.status_changed', at: 'now', statusLabel: 'In Progress', from: 'Planning' },
    ]);
    expect(kinds(progress, progress)).toEqual([]);
    expect(kinds(progress, state({ phase: 'planning', statusLabel: 'in progress' }))).toEqual([]);
    expect(kinds(progress, state({ phase: 'planning', statusLabel: null }))).toEqual([]);
  });

  it('tells about a new comment', () => {
    const c1 = { id: 'c1', author: 'Ana', text: 'First' };
    const c2 = { id: 'c2', author: 'Ana', text: 'Second' };
    expect(kinds(state(), state({ lastComment: c1 }))).toEqual(['team.comment']);
    expect(kinds(state({ lastComment: c1 }), state({ lastComment: c1 }))).toEqual([]);
    const [e] = teamChanges(state({ lastComment: c1 }), state({ lastComment: c2 }), 'now');
    expect(e).toEqual({ kind: 'team.comment', comment: c2 });
  });
});

describe('newAssignments', () => {
  const board = [
    { itemId: 'i1', itemName: 'Banner', personIds: ['p1', 'p2'] },
    { itemId: 'i2', itemName: 'Flyer', personIds: ['p3'] },
  ];

  it('finds new, returned and gone people', () => {
    const r = newAssignments(
      [
        { mondayItemId: 'i1', personId: 'p1', active: true },
        { mondayItemId: 'i2', personId: 'p3', active: false },
        { mondayItemId: 'i2', personId: 'p4', active: true },
      ],
      board,
    );
    expect(r.added).toEqual([{ itemId: 'i1', itemName: 'Banner', personId: 'p2' }]);
    expect(r.returned).toEqual([{ itemId: 'i2', itemName: 'Flyer', personId: 'p3' }]);
    expect(r.gone).toEqual([{ itemId: 'i2', itemName: 'Flyer', personId: 'p4' }]);
  });

  it('leaves people on a task that is no longer on the board', () => {
    const r = newAssignments([{ mondayItemId: 'old', personId: 'p1', active: true }], board);
    expect(r.gone).toEqual([]);
  });

  it('makes the assignment notification', () => {
    expect(
      workAssignedNotification({
        email: 'Mia@X.com',
        itemId: 'i1',
        itemName: 'Banner',
        since: 's',
      }),
    ).toMatchObject({
      recipientEmail: 'mia@x.com',
      kind: 'work.assigned',
      href: '/chat/p/i1',
      dedupeKey: 'work.assigned:i1:s',
    });
  });
});

describe('matchPerson', () => {
  const accounts = [
    { email: 'ana@x.com', name: 'Ana Ruiz' },
    { email: 'pedro@x.com', name: 'Pedro' },
    { email: 'pedro2@x.com', name: 'Pedro' },
  ];
  it('matches by email, else by one exact name', () => {
    expect(matchPerson({ email: 'ANA@x.com', name: 'Other' }, accounts)?.email).toBe('ana@x.com');
    expect(matchPerson({ email: 'a@y.com', name: ' ana ruiz' }, accounts)?.email).toBe('ana@x.com');
    expect(matchPerson({ email: 'a@y.com', name: 'Pedro' }, accounts)).toBeUndefined();
    expect(matchPerson({ email: '', name: '' }, accounts)).toBeUndefined();
  });
});
