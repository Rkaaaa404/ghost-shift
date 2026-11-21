import { INTERNAL_HEIGHT, MAX_INTERNAL_WIDTH } from '../constants';

/** Internal_Resolution for a container of the given CSS size (design: Internal resolution). */
export function internalSize(
  cssW: number,
  cssH: number,
): { w: number; h: number } {
  if (!(cssW >= 1 && cssH >= 1)) return { w: 1, h: 1 };
  const h = Math.min(INTERNAL_HEIGHT, Math.floor(cssH));
  const w = Math.max(
    1,
    Math.min(
      MAX_INTERNAL_WIDTH,
      Math.floor(cssW),
      Math.round((h * cssW) / cssH),
    ),
  );
  return { w, h };
}
