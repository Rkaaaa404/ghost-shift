/** Every case the product can name. A case is playable once a registry holds it. */
export type CaseId = 'case-1' | 'case-2' | 'case-3';

export const CASE_IDS: readonly CaseId[] = ['case-1', 'case-2', 'case-3'];

export const DEFAULT_CASE_ID: CaseId = 'case-1';

export function isCaseId(value: unknown): value is CaseId {
  return (
    typeof value === 'string' && (CASE_IDS as readonly string[]).includes(value)
  );
}
