/** Card dimensions in pixels — shared by the transform, ELK layout, and CSS. */
export const CARD_WIDTH = 300;
export const CARD_HEIGHT = 400;

/** Canonical React Flow edge id for a relationship — shared by transform and filter logic. */
export function edgeId(from: string, to: string, type: string): string {
  return `${from}--${to}--${type}`;
}
