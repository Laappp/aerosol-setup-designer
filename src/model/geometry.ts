import type { ComponentInstance, ComponentType, PortDef, Rotation, Side } from './types';

export const GRID = 10;
export const snap = (v: number) => Math.round(v / GRID) * GRID;

export interface Pt {
  x: number;
  y: number;
}

export interface PortGeom {
  /** Where a tube attaches. */
  x: number;
  y: number;
  /** Outward direction of the port. */
  dx: number;
  dy: number;
  /** Where the editor draws the port handle. */
  hx: number;
  hy: number;
}

const SIDES: Side[] = ['left', 'top', 'right', 'bottom'];
const DIR: Record<Side, [number, number]> = { left: [-1, 0], top: [0, -1], right: [1, 0], bottom: [0, 1] };

function rot(x: number, y: number, r: Rotation): [number, number] {
  switch (r) {
    case 90:
      return [-y, x];
    case 180:
      return [-x, -y];
    case 270:
      return [y, -x];
    default:
      return [x, y];
  }
}

/** Smallest width and height of a resized box. */
export const COMP_MIN = 40;
/** Step of a box size: half of it keeps the edges on the grid around a center on the grid. */
export const COMP_STEP = 2 * GRID;
export const snapSize = (v: number) => Math.max(COMP_MIN, Math.round(v / COMP_STEP) * COMP_STEP);

const valid = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= COMP_MIN;

/** Unrotated size: the size the user gave a box, else the size of its type. Drawn symbols always have the size of their type. */
export function boxSize(c: Pick<ComponentInstance, 'w' | 'h'>, type: ComponentType): { w: number; h: number } {
  if (type.shape !== 'box') return { w: type.width, h: type.height };
  return { w: valid(c.w) ? c.w : type.width, h: valid(c.h) ? c.h : type.height };
}

/** Drawn size. Boxes keep their size when rotated; only their ports move to the next side. */
export function size(c: Pick<ComponentInstance, 'w' | 'h' | 'rotation'>, type: ComponentType): { w: number; h: number } {
  const s = boxSize(c, type);
  if (type.shape === 'box' || c.rotation % 180 === 0) return s;
  return { w: s.h, h: s.w };
}

/**
 * Where a port is. `clearTop`, set while a box shows an icon (see withIconRoom), moves a port on the top edge
 * that would be under the icon to beside it: an inlet in the middle goes left, any other port right.
 */
export function portGeom(c: ComponentInstance & { clearTop?: number }, type: ComponentType, portId: string): PortGeom | null {
  const p = type.ports.find((q) => q.id === portId);
  if (!p) return null;
  const { w, h } = boxSize(c, type);
  const o = p.offset - 0.5;
  let lx: number, ly: number, dx: number, dy: number;
  if (type.shape === 'box') {
    const own = c.flip && p.side === 'top' ? 'bottom' : c.flip && p.side === 'bottom' ? 'top' : p.side;
    const side = SIDES[(SIDES.indexOf(own) + c.rotation / 90) % 4];
    [dx, dy] = DIR[side];
    lx = dx !== 0 ? (dx * w) / 2 : o * w;
    ly = dy !== 0 ? (dy * h) / 2 : o * h;
    if (side === 'top' && c.clearTop && Math.abs(lx) < c.clearTop) lx = (lx < 0 || (lx === 0 && p.id === 'in') ? -1 : 1) * c.clearTop;
  } else {
    const m = c.flip ? -1 : 1;
    const sx = DIR[p.side][0];
    const sy = DIR[p.side][1] * m;
    const x0 = sx !== 0 ? (sx * w) / 2 : o * w;
    const y0 = sy !== 0 ? (sy * h) / 2 : o * h * m;
    [lx, ly] = rot(x0, y0, c.rotation);
    [dx, dy] = rot(sx, sy, c.rotation);
  }
  const hx = c.x + lx;
  const hy = c.y + ly;
  // A junction dot takes tubes at its center so lines meet in one point.
  if (type.shape === 'dot') return { x: c.x, y: c.y, dx, dy, hx, hy };
  return { x: hx, y: hy, dx, dy, hx, hy };
}

/** Ports that exist for this instance. A fixed-ratio diluter has no dilution air port, unless it needs clean air to work. */
export function activePorts(c: ComponentInstance, type: ComponentType): PortDef[] {
  if (type.behavior === 'diluter' && c.params.mode === 'ratio' && c.params.needsAir !== true) return type.ports.filter((p) => p.id !== 'dil');
  return type.ports;
}

const STUB = 20;

/** A loose tube end at p, facing `toward` along the axis on which that point lies farther away. */
function looseGeom(p: Pt, toward: Pt): PortGeom {
  const dx = toward.x - p.x;
  const dy = toward.y - p.y;
  const horiz = Math.abs(dx) >= Math.abs(dy);
  return { x: p.x, y: p.y, dx: horiz ? Math.sign(dx) || 1 : 0, dy: horiz ? 0 : Math.sign(dy), hx: p.x, hy: p.y };
}

const isPortGeom = (g: PortGeom | Pt): g is PortGeom => 'dx' in g;

/** The two ends of a tube for route(). A loose end, given as a point, faces the next point of the path. */
export function tubeEnds(a: PortGeom | Pt, b: PortGeom | Pt, waypoints: Pt[]): { a: PortGeom; b: PortGeom } {
  const lead = (g: PortGeom | Pt): Pt => (isPortGeom(g) ? { x: g.x + g.dx * STUB, y: g.y + g.dy * STUB } : g);
  return {
    a: isPortGeom(a) ? a : looseGeom(a, waypoints[0] ?? lead(b)),
    b: isPortGeom(b) ? b : looseGeom(b, waypoints[waypoints.length - 1] ?? lead(a)),
  };
}

/** Orthogonal path from port a to port b through optional waypoints. */
export function route(a: PortGeom, b: PortGeom, waypoints: Pt[]): Pt[] {
  const pA = { x: a.x + a.dx * STUB, y: a.y + a.dy * STUB };
  const pB = { x: b.x + b.dx * STUB, y: b.y + b.dy * STUB };
  const nodes = [pA, ...waypoints, pB];
  const out: Pt[] = [{ x: a.x, y: a.y }, pA];
  const horizA = a.dx !== 0;
  const horizB = b.dx !== 0;
  for (let i = 0; i < nodes.length - 1; i++) {
    const p = nodes[i];
    const q = nodes[i + 1];
    if (p.x !== q.x && p.y !== q.y) {
      const first = i === 0;
      const last = i === nodes.length - 2;
      if (first && last && horizA === horizB) {
        if (horizA) {
          const mx = snap((p.x + q.x) / 2);
          out.push({ x: mx, y: p.y }, { x: mx, y: q.y });
        } else {
          const my = snap((p.y + q.y) / 2);
          out.push({ x: p.x, y: my }, { x: q.x, y: my });
        }
      } else {
        // Leave along the start port's axis; arrive along the end port's axis.
        const horizontalFirst = last ? !horizB : first ? horizA : true;
        out.push(horizontalFirst ? { x: q.x, y: p.y } : { x: p.x, y: q.y });
      }
    }
    out.push(q);
  }
  out.push({ x: b.x, y: b.y });
  const pts = simplify(out);
  // Two ports on the same spot leave one point; the drawing code needs a line.
  return pts.length > 1 ? pts : [{ x: a.x, y: a.y }, { x: b.x, y: b.y }];
}

function simplify(pts: Pt[]): Pt[] {
  const out: Pt[] = [];
  for (const p of pts) {
    const n = out.length;
    if (n > 0 && out[n - 1].x === p.x && out[n - 1].y === p.y) continue;
    if (n > 1) {
      const a = out[n - 2];
      const b = out[n - 1];
      const collinear = (a.x === b.x && b.x === p.x) || (a.y === b.y && b.y === p.y);
      if (collinear) {
        // Going on in the same direction extends the segment; doubling back cuts off the spike.
        out[n - 1] = p;
        if (a.x === p.x && a.y === p.y) out.pop();
        continue;
      }
    }
    out.push(p);
  }
  return out;
}

const CORNER = 30;

/** SVG path data for a routed tube. Curved rounds every bend, by at most half of the sections next to it. */
export function pathD(pts: Pt[], curved: boolean): string {
  let d = `M${pts[0].x} ${pts[0].y}`;
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i];
    if (!curved || i === pts.length - 1) {
      d += `L${p.x} ${p.y}`;
      continue;
    }
    const a = pts[i - 1];
    const b = pts[i + 1];
    const la = Math.hypot(p.x - a.x, p.y - a.y);
    const lb = Math.hypot(b.x - p.x, b.y - p.y);
    const r = Math.min(CORNER, la / 2, lb / 2);
    d += `L${p.x - ((p.x - a.x) / la) * r} ${p.y - ((p.y - a.y) / la) * r}Q${p.x} ${p.y} ${p.x + ((b.x - p.x) / lb) * r} ${p.y + ((b.y - p.y) / lb) * r}`;
  }
  return d;
}

/** Point at fraction t (0..1) of the way along a path. */
export function pointAt(pts: Pt[], t: number): Pt {
  let left = pathLength(pts) * Math.min(1, Math.max(0, t));
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const len = Math.abs(b.x - a.x) + Math.abs(b.y - a.y);
    if (left <= len && len > 0) return { x: a.x + ((b.x - a.x) * left) / len, y: a.y + ((b.y - a.y) * left) / len };
    left -= len;
  }
  return pts[pts.length - 1];
}

/** Point on a path closest to p, with its fraction along the path. */
export function nearestOnPath(pts: Pt[], p: Pt): Pt & { t: number } {
  const total = pathLength(pts) || 1;
  let best = { x: pts[0].x, y: pts[0].y, t: 0 };
  let bestDist = Infinity;
  let before = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const len = Math.abs(b.x - a.x) + Math.abs(b.y - a.y);
    if (len === 0) continue;
    const f = Math.min(1, Math.max(0, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / (len * len)));
    const x = a.x + (b.x - a.x) * f;
    const y = a.y + (b.y - a.y) * f;
    const dist = Math.hypot(p.x - x, p.y - y);
    if (dist < bestDist) {
      bestDist = dist;
      best = { x, y, t: (before + len * f) / total };
    }
    before += len;
  }
  return best;
}

export function pathLength(pts: Pt[]): number {
  let len = 0;
  for (let i = 1; i < pts.length; i++) len += Math.abs(pts[i].x - pts[i - 1].x) + Math.abs(pts[i].y - pts[i - 1].y);
  return len;
}

/** Midpoint and unit direction of the longest segment; used to place the arrow and label. */
export function longestSegment(pts: Pt[]): { x: number; y: number; ux: number; uy: number } {
  if (pts.length < 2) return { x: pts[0]?.x ?? 0, y: pts[0]?.y ?? 0, ux: 1, uy: 0 };
  let best = 0;
  let bestLen = -1;
  for (let i = 1; i < pts.length; i++) {
    const len = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    if (len > bestLen) {
      bestLen = len;
      best = i;
    }
  }
  const a = pts[best - 1];
  const b = pts[best];
  const len = bestLen || 1;
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, ux: (b.x - a.x) / len, uy: (b.y - a.y) / len };
}

const samePath = (p: Pt[], q: Pt[]) => p.length === q.length && p.every((v, i) => v.x === q[i].x && v.y === q[i].y);

/**
 * Waypoints that redraw the routed path `pts` with segment `seg` (pts[seg] to pts[seg + 1])
 * shifted sideways to `pos`: an x for a vertical segment, a y for a horizontal one.
 * Returns null for the first and last segments, which are fixed to their ports.
 */
export function moveSegment(a: PortGeom, b: PortGeom, pts: Pt[], seg: number, pos: number): Pt[] | null {
  if (seg < 1 || seg > pts.length - 3) return null;
  const vertical = pts[seg].x === pts[seg + 1].x;
  const moved = pts.map((p, i) => (i !== seg && i !== seg + 1 ? p : vertical ? { x: pos, y: p.y } : { x: p.x, y: pos }));
  const corners = moved.slice(1, -1);
  const target = route(a, b, corners);
  // One point on the moved segment follows later component moves better than its two corners.
  const mid = { x: snap((moved[seg].x + moved[seg + 1].x) / 2), y: snap((moved[seg].y + moved[seg + 1].y) / 2) };
  let wps = [...moved.slice(1, seg), mid, ...moved.slice(seg + 2, -1)];
  if (!samePath(route(a, b, wps), target)) wps = corners;
  // Drop every waypoint the router does not need to draw the same path.
  for (let i = wps.length - 1; i >= 0; i--) {
    const fewer = wps.filter((_, j) => j !== i);
    if (samePath(route(a, b, fewer), target)) wps = fewer;
  }
  return wps;
}

/** Index at which a new waypoint keeps the routed path shortest. */
export function bestWaypointIndex(a: PortGeom, b: PortGeom, waypoints: Pt[], p: Pt): number {
  let best = 0;
  let bestLen = Infinity;
  for (let i = 0; i <= waypoints.length; i++) {
    const len = pathLength(route(a, b, [...waypoints.slice(0, i), p, ...waypoints.slice(i)]));
    if (len < bestLen) {
      bestLen = len;
      best = i;
    }
  }
  return best;
}
