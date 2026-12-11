import { describe, expect, it } from 'vitest';

import { itemWatchChanges, type ItemWatch } from './item-watch';

const watch = (over: Partial<ItemWatch> = {}): ItemWatch => ({
  name: '01.08 – LC – title 1',
  group: '📥 Brief & Planning',
  status: 'Planning',
  priority: 'Medium',
  approver: [],
  owner: [],
  responsible: [],
  draftDue: '2026-12-15',
  finalDeadline: '2026-12-24',
  subitems: [
    { id: 's1', name: 'title 1 – Kickoff', status: null },
    { id: 's2', name: 'title 1 – Design', status: 'Working on it' },
  ],
  ...over,
});

describe('itemWatchChanges', () => {
  it('says nothing when nothing changed', () => {
    expect(itemWatchChanges(watch(), watch())).toEqual([]);
    expect(itemWatchChanges(watch(), watch({ priority: 'medium' }))).toEqual([]);
  });

  it('tells every change in one short line', () => {
    const next = watch({
      name: '01.08 – LC – Holiday banner',
      group: '🎨 Production',
      priority: 'Alta',
      owner: ['Vekaz Hadzic'],
      draftDue: '2026-12-18',
      subitems: [
        { id: 's1', name: 'title 1 – Kickoff', status: 'Done' },
        { id: 's2', name: 'title 1 – Design', status: 'Stuck' },
        { id: 's3', name: 'title 1 – Copy', status: 'Working on it' },
      ],
    });
    expect(itemWatchChanges(watch(), next)).toEqual([
      'Renamed to “01.08 – LC – Holiday banner”',
      'Moved to Production',
      'Priority: Medium → Alta',
      'Owner: nobody → Vekaz Hadzic',
      'First draft: Dec 15 → Dec 18',
      'Kickoff: none → Done',
      'Design: Working on it → Stuck',
      'New step “Copy” (Working on it)',
    ]);
  });

  it('leaves out what another notification already says', () => {
    const next = watch({ status: 'Done', group: '✅ Delivered' });
    expect(itemWatchChanges(watch(), next, { status: true, group: true })).toEqual([]);
    expect(itemWatchChanges(watch(), next)).toEqual([
      'Moved to Delivered',
      'Status: Planning → Done',
    ]);
  });

  it('tells about a removed step', () => {
    const next = watch({ subitems: [{ id: 's1', name: 'title 1 – Kickoff', status: null }] });
    expect(itemWatchChanges(watch(), next)).toEqual(['Step “Design” removed']);
  });
});
