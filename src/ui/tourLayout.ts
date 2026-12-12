/** Where the card of the guided tour goes, apart from the DOM so it can be tested. */

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Size {
  w: number;
  h: number;
}

/** Space between the highlighted area and the card. */
const GAP = 14;
/** Space the card keeps from the edges of the window. */
const MARGIN = 12;

/**
 * Top left corner of the card. It goes beside the highlighted area, on the first side where it fits:
 * right, left, below, above. Where none does, as for the large canvas in a small window, it sits inside
 * the area at its bottom right corner. Without an area it is centered. It always stays inside the window.
 */
export function placeCard(target: Rect | null, card: Size, view: Size): { x: number; y: number } {
  const clampX = (x: number) => Math.min(Math.max(x, MARGIN), Math.max(MARGIN, view.w - card.w - MARGIN));
  const clampY = (y: number) => Math.min(Math.max(y, MARGIN), Math.max(MARGIN, view.h - card.h - MARGIN));
  if (!target) return { x: clampX((view.w - card.w) / 2), y: clampY((view.h - card.h) / 2) };
  const midX = target.x + target.w / 2 - card.w / 2;
  const midY = target.y + target.h / 2 - card.h / 2;
  const right = target.x + target.w + GAP;
  const left = target.x - GAP - card.w;
  const below = target.y + target.h + GAP;
  const above = target.y - GAP - card.h;
  const fitsHigh = card.h + 2 * MARGIN <= view.h;
  const fitsWide = card.w + 2 * MARGIN <= view.w;
  const sides = [
    { x: right, y: midY, fits: fitsHigh && right + card.w + MARGIN <= view.w },
    { x: left, y: midY, fits: fitsHigh && left >= MARGIN },
    { x: midX, y: below, fits: fitsWide && below + card.h + MARGIN <= view.h },
    { x: midX, y: above, fits: fitsWide && above >= MARGIN },
  ];
  const side = sides.find((s) => s.fits);
  if (side) return { x: clampX(side.x), y: clampY(side.y) };
  return { x: clampX(target.x + target.w - card.w - GAP), y: clampY(target.y + target.h - card.h - GAP) };
}

/** The smallest rectangle around all of them; null for none. */
export function union(rects: Rect[]): Rect | null {
  if (!rects.length) return null;
  const x0 = Math.min(...rects.map((r) => r.x));
  const y0 = Math.min(...rects.map((r) => r.y));
  const x1 = Math.max(...rects.map((r) => r.x + r.w));
  const y1 = Math.max(...rects.map((r) => r.y + r.h));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/**
 * Elements that lie together, as buttons side by side, become one area; elements apart, as a button in the toolbar
 * and a panel lower down, stay apart. Two areas join when they come within `gap` of each other.
 */
export function clusters(rects: Rect[], gap = 12): Rect[] {
  const near = (a: Rect, b: Rect) => a.x - gap < b.x + b.w && b.x - gap < a.x + a.w && a.y - gap < b.y + b.h && b.y - gap < a.y + a.h;
  const out = [...rects];
  for (let merged = true; merged; ) {
    merged = false;
    for (let i = 0; i < out.length && !merged; i++)
      for (let j = i + 1; j < out.length && !merged; j++)
        if (near(out[i], out[j])) {
          out[i] = union([out[i], out[j]])!;
          out.splice(j, 1);
          merged = true;
        }
  }
  return out;
}
