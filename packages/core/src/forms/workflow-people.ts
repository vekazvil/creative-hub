import type { WorkflowNames } from './project-plan';

/*
 * The people outside the creative team that a project brings in, kept by the admins on the
 * Approvers page (one row in `settings`): finance for budgets, legal for claims and compliance,
 * the packaging contact for packaging, and who approves emails to outside contacts when a
 * project has no owner.
 */

export const WORKFLOW_PEOPLE_KEY = 'workflow_people';

export interface WorkflowPerson {
  name: string;
  email: string;
}

export type WorkflowRole = keyof WorkflowNames;

export const WORKFLOW_ROLES: { id: WorkflowRole; label: string; hint: string }[] = [
  { id: 'finance', label: 'Finance', hint: 'Approves the budget of a complex project.' },
  { id: 'legal', label: 'Legal', hint: 'Reviews claims and compliance on a complex project.' },
  {
    id: 'packaging',
    label: 'Packaging legal',
    hint: 'Gets every packaging project for legal review.',
  },
];

export interface WorkflowPeople {
  finance?: WorkflowPerson;
  legal?: WorkflowPerson;
  packaging?: WorkflowPerson;
  /** Approve emails to outside contacts when the project has no owner, in this order. */
  emailApprovers: string[];
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function person(value: unknown): WorkflowPerson | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const { name, email } = value as { name?: unknown; email?: unknown };
  if (typeof email !== 'string' || !EMAIL.test(email.trim())) return undefined;
  return {
    name: (typeof name === 'string' ? name.trim() : '').slice(0, 120) || email.trim(),
    email: email.trim().toLowerCase(),
  };
}

/** The stored row as the app uses it; anything malformed is left out. */
export function readWorkflowPeople(value: unknown): WorkflowPeople {
  const v = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  const out: WorkflowPeople = {
    emailApprovers: (Array.isArray(v.emailApprovers) ? v.emailApprovers : [])
      .filter((e): e is string => typeof e === 'string' && EMAIL.test(e.trim()))
      .map((e) => e.trim().toLowerCase())
      .slice(0, 5),
  };
  for (const { id } of WORKFLOW_ROLES) {
    const p = person(v[id]);
    if (p) out[id] = p;
  }
  return out;
}

/** Their names, for the task names on the board. */
export function workflowNames(people: WorkflowPeople): WorkflowNames {
  return {
    ...(people.finance && { finance: people.finance.name }),
    ...(people.legal && { legal: people.legal.name }),
    ...(people.packaging && { packaging: people.packaging.name }),
  };
}
