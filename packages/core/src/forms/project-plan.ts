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
 * With `tailored` (TAILORED_PLAN): a complex request (see `assessComplexity`) also gets the
 * tasks its brief calls for: budget, vendor and retailer specs, legal, a review and a
 * stakeholder approval. Every packaging project gets its legal review, complex or not. Any
 * other simple request keeps exactly the steps of its type.
 */

/** Who does the tasks of finance and legal, by name, so the task says whose it is. */
export interface WorkflowNames {
  finance?: string;
  legal?: string;
  /** Packaging goes to its own person, who coordinates with the packaging lawyer. */
  packaging?: string;
}

export interface ProjectPlanOptions {
  /** Add the tasks of a complex request. Off: the steps of the type only. */
  tailored?: boolean;
  people?: WorkflowNames;
}

type Data = Pick<RequestFormData, 'values' | 'pieces'>;

const BEFORE_DEPLOYMENT = 'Deployment';

/** The roles outside the creative team that a request brings in. */
export function workflowRoles(type: WorkType, data: Data): (keyof WorkflowNames)[] {
  const { level, signals } = assessComplexity(type, data);
  const has = (s: (typeof signals)[number]) => signals.includes(s);
  const roles: (keyof WorkflowNames)[] = [];
  if (level === 'complex' && has('produced')) roles.push('finance');
  if (has('packaging')) roles.push('packaging');
  else if (level === 'complex' && has('legal')) roles.push('legal');
  return roles;
}

const by = (task: string, name?: string) => (name?.trim() ? `${task} (${name.trim()})` : task);

/** The extra tasks of the whole project, by where they go; null when it gets none. */
function extraTasks(type: WorkType, data: Data, people: WorkflowNames = {}) {
  const { level, signals } = assessComplexity(type, data);
  const complex = level === 'complex';
  const has = (s: (typeof signals)[number]) => signals.includes(s);
  const legal = has('packaging')
    ? by('Legal review', people.packaging ?? people.legal)
    : complex && has('legal') && by('Legal review', people.legal);
  if (!complex && !legal) return null;
  return {
    complex,
    // Right after the kickoff: what must be known or agreed before the work starts.
    start: complex
      ? [
          has('produced') &&
            (people.finance?.trim()
              ? `Budget approval (Finance, ${people.finance.trim()})`
              : 'Budget approval (Finance)'),
          has('vendor') && 'Vendor specs and quote',
          has('retailer') && 'Retailer specs',
        ].filter((t): t is string => !!t)
      : [],
    // Before anything goes out.
    end: [legal, complex && 'Stakeholder approval'].filter((t): t is string => !!t),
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
  const extra = opts.tailored ? extraTasks(type, data, opts.people) : null;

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
  const steps: string[] = processSteps(type, data.values, { complex: !!extra?.complex });
  const all = extra
    ? withClosing([steps[0]!, ...extra.start, ...steps.slice(1)], extra.end)
    : steps;
  tasks = all.map((s) => named(null, s));
  // Follow-ups come right after the kickoff: the work waits on them.
  return [tasks[0]!, ...followUps, ...tasks.slice(1)];
}
