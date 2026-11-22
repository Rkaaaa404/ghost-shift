import { createContext, useContext } from 'react';
import type { GuideTarget } from './guide';

/** The targets to outline for the active Guide_Step (`highlightTargets`); empty when no step runs. */
export const GuideContext = createContext<ReadonlySet<GuideTarget>>(new Set());

const ACTIVE = { 'data-guide-active': '' } as const;
const INACTIVE = {} as const;

/**
 * The attributes a control spreads on itself to take the Guide_Highlight:
 * `{ 'data-guide-active': '' }` while it is a target of the active step, else
 * nothing. The static dashed frame comes from `app.css` (D14).
 */
export function useGuideTarget(name: GuideTarget): {
  'data-guide-active'?: '';
} {
  return useContext(GuideContext).has(name) ? ACTIVE : INACTIVE;
}
