import { isWitness } from '../mapping';

/**
 * Moves focus to the 2D Witness_Panel radio of a witness when the scene's own control is going away.
 * If nothing matches, focus is left to the browser (11.5).
 */
export function moveFocusToWitnessPanel(witness: unknown): void {
  if (!isWitness(witness)) return;
  const el = document.querySelector(`[data-gs-witness="${witness}"]`);
  if (el instanceof HTMLElement) el.focus();
}
