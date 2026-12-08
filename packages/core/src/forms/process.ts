import type { FieldValues, RequestFormData, WorkType } from './types';
import { getWorkType } from './work-types';

/*
 * The steps of a project (its subitems on Monday), chosen by the type of work instead of the
 * same four for everything (V1 brief questions review, section 3):
 *   - every project starts with a kickoff (a call or the kickoff questions);
 *   - no Copy step when the requester supplies the copy;
 *   - Review only for complex or high-visibility work;
 *   - Deployment only when something is published, sent or uploaded.
 * The table below is a first version from those rules; the creative team's own Workflow
 * Templates should replace it once we have them.
 */

export type ProcessStep = 'Kickoff' | 'Copy' | 'Design' | 'Review' | 'Deployment';

interface StepRule {
  /** The creative team writes the copy. False: the requester supplies it, or there is none. */
  copy: boolean;
  /** Complex or high-visibility work. */
  review: boolean;
  /** Something is published, sent or uploaded at the end. */
  deployment: boolean;
}

const RULES: Record<string, StepRule> = {
  sell: { copy: true, review: false, deployment: false },
  ads: { copy: true, review: true, deployment: true },
  pack: { copy: false, review: true, deployment: false },
  event: { copy: true, review: false, deployment: false },
  deck: { copy: true, review: false, deployment: false },
  video: { copy: true, review: true, deployment: true },
  social: { copy: true, review: false, deployment: true },
  pos: { copy: true, review: false, deployment: false },
  ecom: { copy: false, review: false, deployment: true },
  photo: { copy: false, review: false, deployment: false },
  merch: { copy: false, review: false, deployment: false },
  email: { copy: false, review: false, deployment: true },
  print: { copy: true, review: false, deployment: false },
  brand: { copy: true, review: true, deployment: false },
};
/** A type we have no rule for (a form built by AI): the team writes and designs. */
const DEFAULT_RULE: StepRule = { copy: true, review: false, deployment: false };

const said = (values: FieldValues | undefined, id: string) => {
  const v = values?.[id];
  return Array.isArray(v) ? v.join(' ') : (v ?? '');
};

/** The steps of one piece of work of this type, in order. Empty when it has its own process. */
export function processSteps(
  type: WorkType,
  values?: FieldValues,
  opts: { complex?: boolean } = {},
): ProcessStep[] {
  if (type.process) return [];
  const rule = RULES[type.id] ?? DEFAULT_RULE;
  // A deck whose content the requester sends needs no copy step.
  const ownCopy = said(values, 'who_supplies_the_content') === 'I send the content';
  // A legal or compliance check, or a giveaway with its legal checks, makes the work complex.
  const legal =
    /^(yes|not sure)$/i.test(said(values, 'legal_or_compliance_check')) ||
    said(values, 'is_it_a_giveaway') === 'Yes';
  return [
    'Kickoff',
    rule.copy && !ownCopy && 'Copy',
    'Design',
    (rule.review || legal || opts.complex) && 'Review',
    rule.deployment && 'Deployment',
  ].filter((s): s is ProcessStep => !!s);
}

/** The pieces of a request with their steps: one for most work, one per piece for a campaign. */
export function processPlan(
  type: WorkType,
  data?: Pick<RequestFormData, 'values' | 'pieces'>,
): { piece: string | null; steps: ProcessStep[] }[] {
  if (type.process) return [];
  if (type.id !== 'campaign') return [{ piece: null, steps: processSteps(type, data?.values) }];
  const seen = new Map<string, number>();
  return (data?.pieces ?? []).map((piece) => {
    const pt = getWorkType(piece.type);
    const name = pt?.name ?? piece.type;
    const n = (seen.get(name) ?? 0) + 1;
    seen.set(name, n);
    return {
      piece: n > 1 ? `${name} ${n}` : name,
      // A campaign is complex work: every piece is reviewed.
      steps: pt
        ? processSteps(pt, piece.values, { complex: true })
        : (['Kickoff', 'Design'] as ProcessStep[]),
    };
  });
}

/** The steps in words, for the form and the brief: "Kickoff → Copy → Design". */
export function subitemsText(
  type: WorkType,
  data?: Pick<RequestFormData, 'values' | 'pieces'>,
): string {
  if (type.process) return 'Process to be decided for website work';
  if (type.id === 'campaign') {
    const plan = processPlan(type, data);
    if (!plan.length) return 'Kickoff, then the steps of each piece';
    return plan.map((p) => `${p.piece}: ${p.steps.join(' → ')}`).join('; ');
  }
  return processSteps(type, data?.values).join(' → ');
}
