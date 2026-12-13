import { assessComplexity } from './complexity';
import { contactFollowUps } from './contacts';
import { processPlan, processSteps } from './process';
import type { RequestFormData, WorkType } from './types';

/*
 * The tasks of a project (its subitems on Monday), built for that project.
 *
 * Always: the steps of the type (see `processSteps`), and a follow-up for every outside contact
 * nobody can reach yet.
 *
 * With `tailored` (off until the creative team confirms the list): a complex request also gets
 * the tasks its brief calls for: budget, vendor and retailer specs, legal, a review and a
 * stakeholder approval. A simple request keeps exactly the steps of its type.
 */

export interface ProjectPlanOptions {
  /** Add the tasks of a complex request. Off: the steps of the type only. */
  tailored?: boolean;
}

type Data = Pick<RequestFormData, 'values' | 'pieces'>;

const BEFORE_DEPLOYMENT = 'Deployment';

/** Tasks of the whole project that a complex request adds, by where they go. */
function complexTasks(type: WorkType, data: Data) {
  const { level, signals } = assessComplexity(type, data);
  if (level !== 'complex') return null;
  const has = (s: (typeof signals)[number]) => signals.includes(s);
  return {
    // Right after the kickoff: what must be known or agreed before the work starts.
    start: [
      has('produced') && 'Budget approval (Finance)',
      has('vendor') && 'Vendor specs and quote',
      has('retailer') && 'Retailer specs',
    ].filter((t): t is string => !!t),
    // Before anything goes out.
    end: [(has('legal') || has('packaging')) && 'Legal review', 'Stakeholder approval'].filter(
      (t): t is string => !!t,
    ),
  };
}

/** Puts the closing tasks before Deployment, or at the end when nothing is deployed. */
function withClosing(steps: string[], closing: string[]): string[] {
  const at = steps.indexOf(BEFORE_DEPLOYMENT);
  return at < 0 ? [...steps, ...closing] : [...steps.slice(0, at), ...closing, ...steps.slice(at)];
}

/** The subitem names of a project, in the order they are done. */
export function projectTasks(
  type: WorkType,
  data: Data,
  title: string,
  opts: ProjectPlanOptions = {},
): string[] {
  const named = (piece: string | null, step: string) => `${piece ?? title} – ${step}`;
  const followUps = contactFollowUps(data.values).map((t) => named(null, `Follow up: ${t}`));
  const extra = opts.tailored ? complexTasks(type, data) : null;

  let tasks: string[];
  if (type.process) {
    // Website work has its own process: only what we add ourselves.
    tasks = extra ? [...extra.start, ...extra.end].map((t) => named(null, t)) : [];
    return [...followUps, ...tasks];
  }
  if (type.id === 'campaign') {
    // The project's own tasks once, then every piece with its steps.
    const pieces = processPlan(type, data).flatMap((p) => p.steps.map((s) => named(p.piece, s)));
    tasks = extra
      ? [
          ...extra.start.map((t) => named(null, t)),
          ...pieces,
          ...extra.end.map((t) => named(null, t)),
        ]
      : pieces;
    return [...followUps, ...tasks];
  }
  // A complex request is always reviewed.
  const steps: string[] = processSteps(type, data.values, { complex: !!extra });
  const all = extra
    ? withClosing([steps[0]!, ...extra.start, ...steps.slice(1)], extra.end)
    : steps;
  tasks = all.map((s) => named(null, s));
  // Follow-ups come right after the kickoff: the work waits on them.
  return [tasks[0]!, ...followUps, ...tasks.slice(1)];
}
