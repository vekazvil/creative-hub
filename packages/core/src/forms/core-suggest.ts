import type { RequestMode } from '../enums';
import { noticeCheck, URGENT_WORKING_DAYS } from '../working-days';
import { F } from './sections';
import type { FieldValues, RequestFormData, WorkType } from './types';

/*
 * Priority, creative freedom and language are suggested, not asked (V1 brief questions review):
 * the form fills them in with a reason, the chat does not ask for them, and the requester can
 * change any of them. A changed answer stays theirs; the form then says what was suggested.
 */

/** The answers the form suggests itself instead of asking. */
export const SUGGESTED_FIELDS: ReadonlySet<string> = new Set([F.priority, F.freedom, F.language]);

export interface CoreSuggestion {
  value: string;
  /** Why, in one line, shown under the field. */
  reason: string;
}

const text = (v: FieldValues[string] | undefined) =>
  Array.isArray(v) ? v.join(' ') : typeof v === 'string' ? v : '';

const SPANISH_WORDS =
  /\b(el|los|las|una?|para|con|que|del|por|nuestr[oa]s?|productos?|nuevo|nueva|clientes?|ventas|marca|tienda)\b/gi;
const ENGLISH_WORDS =
  /\b(the|and|for|with|our|new|customers?|sales|brand|store|this|that|show)\b/gi;

/** Spanish, English or both, from how the requester wrote the key message and the objective. */
function languageOf(values: FieldValues): CoreSuggestion {
  const written = [text(values[F.message]), text(values[F.objective]), text(values[F.title])]
    .join(' ')
    .trim();
  const es = (written.match(SPANISH_WORDS) ?? []).length + (/[ñáéíóú¿¡]/i.test(written) ? 2 : 0);
  const en = (written.match(ENGLISH_WORDS) ?? []).length;
  if (!written)
    return { value: 'English', reason: 'Suggested. Change it if the piece is in Spanish or both.' };
  if (es >= 2 && en >= 2)
    return {
      value: 'Bilingual',
      reason: 'Your key message and objective mix Spanish and English.',
    };
  if (es > en)
    return { value: 'Spanish', reason: 'Your key message and objective are in Spanish.' };
  return { value: 'English', reason: 'Your key message and objective are in English.' };
}

/** What the form suggests for priority, creative freedom and language, with the reasons. */
export function suggestCoreAnswers(
  type: WorkType,
  mode: RequestMode,
  values: FieldValues,
  today: string,
): Partial<Record<string, CoreSuggestion>> {
  const out: Partial<Record<string, CoreSuggestion>> = {};

  // The same rule as the approval: the nearest of the two dates, in Texas working days.
  const notice = noticeCheck([text(values[F.firstDraft]), text(values[F.finalFiles])], today);
  if (notice) {
    const which = notice.deadline === text(values[F.firstDraft]) ? 'First draft' : 'Final files';
    const days = Math.max(notice.workingDays, 0);
    const when = `${which} in ${days} working day${days === 1 ? '' : 's'}`;
    out[F.priority] = notice.urgent
      ? {
          value: 'Urgent',
          reason: `${when}: under ${URGENT_WORKING_DAYS} is urgent, so the PM or creative manager approves first.`,
        }
      : { value: 'Normal', reason: `${when}, the usual time for the team.` };
  } else {
    out[F.priority] = { value: 'Normal', reason: 'Suggested until the dates are set.' };
  }

  out[F.freedom] =
    mode === 'update'
      ? { value: 'Low', reason: 'An update keeps the look of the existing piece.' }
      : {
          value: 'Medium',
          reason:
            'Usual for new work. High leaves room for new ideas, Low follows the brand rules closely.',
        };

  if (!type.noText) out[F.language] = languageOf(values);
  return out;
}

/**
 * The draft with the suggested answers filled in: an empty answer, or one we suggested earlier,
 * follows the current suggestion; an answer the requester (or the chat) gave stays.
 */
export function withCoreSuggestions(
  data: RequestFormData,
  type: WorkType,
  mode: RequestMode,
  today: string,
): RequestFormData {
  const suggestions = suggestCoreAnswers(type, mode, data.values, today);
  let values = data.values;
  let meta = data.meta;
  for (const [id, s] of Object.entries(suggestions)) {
    if (!s) continue;
    const current = text(data.values[id]);
    const ours = data.meta?.[id]?.source === 'ai';
    if (current && !ours) continue;
    if (current === s.value && data.meta?.[id]?.note === s.reason) continue;
    values = { ...values, [id]: s.value };
    meta = { ...meta, [id]: { source: 'ai', note: s.reason, checked: true } };
  }
  return values === data.values ? data : { ...data, values, meta };
}
