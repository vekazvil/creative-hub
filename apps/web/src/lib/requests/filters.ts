/**
 * Filters on "My requests", kept in the URL (?tab=drafts&type=event,sell&brand=01&due=week&q=expo)
 * so a filtered list can be shared or bookmarked. Shared by the page (server) and the
 * filter menu (client).
 */

/**
 * Status tabs. My requests shows all of them together unless one is picked. A deleted draft
 * (cancelled) is never listed.
 */
export const TABS = [
  {
    id: 'active',
    label: 'In progress',
    statuses: ['failed', 'pending_approval', 'submitted', 'approved', 'creating', 'created'],
  },
  { id: 'drafts', label: 'Drafts', statuses: ['draft'] },
  { id: 'archived', label: 'Archived', statuses: ['rejected'] },
] as const satisfies readonly { id: string; label: string; statuses: readonly string[] }[];
export type TabId = (typeof TABS)[number]['id'];
/** What My requests shows: everything (the default), or one of the tabs. */
export type TabView = TabId | 'all';

export const PAGE_SIZE = 20;

export function parseTab(v: unknown): TabView {
  if (v === 'closed') return 'archived'; // the tab's earlier name, kept for old links
  return TABS.some((t) => t.id === v) ? (v as TabId) : 'all';
}

/** How My requests lays the requests out. */
export const VIEWS = ['list', 'calendar', 'gantt'] as const;
export type RequestsView = (typeof VIEWS)[number];

export function parseView(v: unknown): RequestsView {
  return VIEWS.includes(v as RequestsView) ? (v as RequestsView) : 'list';
}

/** What else the address of My requests holds besides tab, filters and page. */
export interface ViewParams {
  view?: RequestsView;
  /** Calendar: the month shown, "2026-11". */
  month?: string | null;
  /** Gantt: the Monday the range starts on, "2026-10-26". */
  from?: string | null;
}

export function parsePage(v: unknown): number {
  const n = typeof v === 'string' ? Number.parseInt(v, 10) : 1;
  return Number.isFinite(n) && n > 0 ? Math.min(n, 10_000) : 1;
}

export const DUE_OPTIONS = [
  { id: 'overdue', label: 'Overdue' },
  { id: 'week', label: 'Next 7 days' },
  { id: 'month', label: 'Next 30 days' },
  { id: 'none', label: 'No date yet' },
] as const;
export type DueFilter = (typeof DUE_OPTIONS)[number]['id'];

export interface RequestFilters {
  types: string[];
  brands: string[];
  /** Reporter ids: requests sent through a public link made for them. */
  reporters: string[];
  due: DueFilter | null;
  /** Words looked for in the request name (the search field in the top bar). */
  q: string;
}

export const NO_FILTERS: RequestFilters = {
  types: [],
  brands: [],
  reporters: [],
  due: null,
  q: '',
};

type Params = Record<string, string | string[] | undefined>;

const list = (v: string | string[] | undefined) =>
  (Array.isArray(v) ? v.join(',') : (v ?? ''))
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 30);

export function parseFilters(params: Params): RequestFilters {
  const due = typeof params.due === 'string' ? params.due : '';
  return {
    types: list(params.type),
    brands: list(params.brand),
    reporters: list(params.reporter).filter((id) => /^[0-9a-f-]{36}$/i.test(id)),
    due: DUE_OPTIONS.some((o) => o.id === due) ? (due as DueFilter) : null,
    q: (typeof params.q === 'string' ? params.q : '').trim().slice(0, 80),
  };
}

export function activeFilterCount(f: RequestFilters): number {
  return f.types.length + f.brands.length + f.reporters.length + (f.due ? 1 : 0) + (f.q ? 1 : 0);
}

/** The query string for a tab, filters, page and view; empty parts are left out. */
export function filtersQuery(tab: string, f: RequestFilters, page = 1, v: ViewParams = {}): string {
  const q = new URLSearchParams();
  if (tab !== 'all') q.set('tab', tab);
  if (v.view && v.view !== 'list') q.set('view', v.view);
  if (v.view === 'calendar' && v.month) q.set('month', v.month);
  if (v.view === 'gantt' && v.from) q.set('from', v.from);
  if (f.types.length) q.set('type', f.types.join(','));
  if (f.brands.length) q.set('brand', f.brands.join(','));
  if (f.reporters.length) q.set('reporter', f.reporters.join(','));
  if (f.due) q.set('due', f.due);
  if (f.q) q.set('q', f.q);
  if (page > 1) q.set('page', String(page));
  const s = q.toString();
  return s ? `?${s}` : '';
}

export function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
