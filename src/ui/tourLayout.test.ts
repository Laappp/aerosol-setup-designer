import { describe, expect, it } from 'vitest';
import { clusters, placeCard, union, type Rect } from './tourLayout';

const view = { w: 1500, h: 950 };
const card = { w: 310, h: 220 };
const inside = (p: { x: number; y: number }, v = view) => p.x >= 0 && p.y >= 0 && p.x + card.w <= v.w && p.y + card.h <= v.h;
const overlaps = (p: { x: number; y: number }, r: Rect) => p.x < r.x + r.w && p.x + card.w > r.x && p.y < r.y + r.h && p.y + card.h > r.y;

describe('guided tour card', () => {
  it('is centered without an area to point at', () => {
    expect(placeCard(null, card, view)).toEqual({ x: 595, y: 365 });
  });

  it('goes beside the area, right of a panel on the left', () => {
    const palette = { x: 0, y: 70, w: 210, h: 560 };
    const p = placeCard(palette, card, view);
    expect(inside(p)).toBe(true);
    expect(overlaps(p, palette)).toBe(false);
    expect(p.x).toBeGreaterThan(210);
  });

  it('goes left of a panel on the right', () => {
    const inspector = { x: 1210, y: 70, w: 290, h: 560 };
    const p = placeCard(inspector, card, view);
    expect(overlaps(p, inspector)).toBe(false);
    expect(p.x + card.w).toBeLessThan(1210);
  });

  it('goes above a panel along the bottom', () => {
    const table = { x: 0, y: 640, w: 1500, h: 310 };
    const p = placeCard(table, card, view);
    expect(inside(p)).toBe(true);
    expect(overlaps(p, table)).toBe(false);
  });

  it('stays in the window inside an area that fills it', () => {
    const small = { w: 1024, h: 700 };
    const canvas = { x: 200, y: 60, w: 600, h: 440 };
    const p = placeCard(canvas, card, small);
    expect(inside(p, small)).toBe(true);
    // Too little room on every side: it sits in the bottom right corner of the area.
    const all = { x: 0, y: 0, w: 1024, h: 700 };
    const q = placeCard(all, card, small);
    expect(inside(q, small)).toBe(true);
    expect(q.x + card.w).toBeGreaterThan(900);
  });

  it('highlights several elements as one area', () => {
    expect(union([{ x: 10, y: 5, w: 20, h: 10 }, { x: 50, y: 0, w: 10, h: 30 }])).toEqual({ x: 10, y: 0, w: 50, h: 30 });
    expect(union([])).toBeNull();
  });
});

describe('guided tour areas', () => {
  it('join elements side by side and keep apart those on another row', () => {
    const theme = { x: 1110, y: 10, w: 200, h: 26 };
    const tubes = { x: 12, y: 44, w: 160, h: 26 };
    const display = { x: 178, y: 44, w: 120, h: 26 };
    expect(clusters([theme, tubes, display])).toEqual([theme, { x: 12, y: 44, w: 286, h: 26 }]);
  });
});
