import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent, type RefObject } from 'react';
import { endOn, isLoose, type ComponentInstance, type ComponentType, type Note, type PortRef, type Project, type Tube } from '../model/types';
import { BOX_MIN, BOX_PORTS, boxPortGeom } from '../model/notes';
import { activePorts, bestWaypointIndex, boxSize, snapSize, longestSegment, moveSegment, nearestOnPath, pathD, pointAt, portGeom, route, size, snap, tubeEnds, type PortGeom, type Pt } from '../model/geometry';
import { typeMap } from '../library/builtin';
import { colorLegend } from '../model/colors';
import { formatIn } from '../model/units';
import { formatNumber, type Solution } from '../solver/solve';
import { useStore } from '../store';
import { ComponentSymbol, ICON_GRAY } from './Symbol';
import { withIconRoom } from '../library/icons';
import { ACCENT, FONT, THEMES } from './theme';

type Drag =
  | { kind: 'pan'; sx: number; sy: number; vx: number; vy: number; moved: boolean }
  /** Moving the selected components; base is the setup when the drag began, dx and dy the last applied shift. */
  | { kind: 'comp'; ids: Set<string>; start: Pt; base: Project; dx: number; dy: number; moved: boolean }
  /** Shift-drag on the background: selects the components inside the box. */
  | { kind: 'box'; start: Pt }
  | { kind: 'note'; id: string; gx: number; gy: number; box: boolean; moved: boolean }
  /** Dragging the corner of a text box to resize it. */
  | { kind: 'nresize'; id: string; moved: boolean }
  /** Dragging the corner of a box component to resize it; left, top is its top left corner, which stays. */
  | { kind: 'cresize'; id: string; left: number; top: number; moved: boolean }
  /** Dragging the tubing legend; gx, gy is the grab point relative to its corner. */
  | { kind: 'legend'; gx: number; gy: number; moved: boolean }
  /** Dragging the color legend; gx, gy is the grab point relative to its corner. */
  | { kind: 'clegend'; gx: number; gy: number; moved: boolean }
  | { kind: 'wp'; tubeId: string; index: number; moved: boolean }
  /** Dragging one section of a tube sideways; a, b and pts are the route when the drag began. */
  | { kind: 'seg'; tubeId: string; a: PortGeom; b: PortGeom; pts: Pt[]; seg: number; pos: number; moved: boolean }
  /** Dragging a tube's name and flow text; gx, gy is the grab point relative to the text anchor. */
  | { kind: 'label'; tubeId: string; pts: Pt[]; gx: number; gy: number; sx: number; sy: number; moved: boolean }
  /** Dragging the text under a symbol; gx, gy is the grab point minus the current offset. */
  | { kind: 'clabel'; id: string; gx: number; gy: number; sx: number; sy: number; moved: boolean }
  | { kind: 'tube'; from: PortRef; start: Pt }
  /** Dragging one end of a tube off its port, to leave it loose or put it on another port. */
  | { kind: 'end'; tubeId: string; side: 'from' | 'to'; sx: number; sy: number; moved: boolean };

const PORT_SNAP = 16;
/** Drag data of the "Add text" button, told apart from component type ids. */
export const NOTE_DRAG = '@note';
/** Font size of a new text; it matches addNote in the store. */
const NOTE_SIZE = 12;
const portKey = (r: PortRef) => `${r.component}:${r.port}`;

export function Canvas({ sol, svgRef }: { sol: Solution; svgRef: RefObject<SVGSVGElement | null> }) {
  const project = useStore((s) => s.project);
  const selection = useStore((s) => s.selection);
  const multi = useStore((s) => s.multi);
  const [box, setBox] = useState<{ a: Pt; b: Pt } | null>(null);
  const view = useStore((s) => s.view);
  const theme = THEMES[useStore((s) => s.theme)];
  const types = useMemo(() => typeMap(project), [project]);
  const hide = useMemo(() => new Set(project.hide ?? []), [project.hide]);
  const showId = !hide.has('tubeId');
  const showFlow = !hide.has('tubeFlow');
  const showLength = !hide.has('tubeLength');
  /** Off = the drawing for publication: no vacuum and compressed air ports, lines and parts. */
  const showUtility = !hide.has('utility');
  /** A box with a shown icon is taller; geometry is worked out from the component as drawn. */
  const showIcons = !hide.has('icons');
  const room = <C extends ComponentInstance>(c: C, type: ComponentType): C => withIconRoom(c, type, showIcons);
  const drag = useRef<Drag | null>(null);
  const [preview, setPreview] = useState<{ from: Pt; to: Pt } | null>(null);
  const lastWaypointPress = useRef({ key: '', t: 0 });
  const fitRequest = useStore((s) => s.fitRequest);
  const placingNote = useStore((s) => s.placingNote);
  /** Where a new text would go, shown while "Add text" waits for a click. */
  const [ghost, setGhost] = useState<Pt | null>(null);

  // Fit the whole drawing in view on load and when asked.
  useEffect(() => {
    const st = useStore.getState();
    const svg = svgRef.current;
    if (!svg || !st.project.components.length) return;
    const tm = typeMap(st.project);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const c of st.project.components) {
      const type = tm.get(c.typeId);
      if (!type) continue;
      const s = size(room(c, type), type);
      x0 = Math.min(x0, c.x - s.w / 2);
      x1 = Math.max(x1, c.x + s.w / 2);
      y0 = Math.min(y0, c.y - s.h / 2);
      y1 = Math.max(y1, c.y + s.h / 2);
    }
    for (const n of st.project.notes ?? []) {
      if (!n.box) continue;
      x0 = Math.min(x0, n.x);
      x1 = Math.max(x1, n.x + n.box.w);
      y0 = Math.min(y0, n.y);
      y1 = Math.max(y1, n.y + n.box.h);
    }
    if (st.project.tubes.length) y1 += 70 + 16 * st.project.materials.length; // room for the legend
    else if (colorLegend(st.project).length) y1 += 70 + 16 * colorLegend(st.project).length; // room for the color legend
    const r = svg.getBoundingClientRect();
    const margin = 50;
    const k = Math.min(1.5, (r.width - 2 * margin) / (x1 - x0), (r.height - 2 * margin) / (y1 - y0));
    st.setView({ k, x: r.width / 2 - ((x0 + x1) / 2) * k, y: r.height / 2 - ((y0 + y1) / 2) * k });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitRequest]);

  const compById = useMemo(() => new Map(project.components.map((c) => [c.id, c])), [project.components]);
  const occupied = useMemo(() => {
    const s = new Set<string>();
    for (const t of project.tubes) {
      if (!isLoose(t.from)) s.add(portKey(t.from));
      if (!isLoose(t.to)) s.add(portKey(t.to));
    }
    return s;
  }, [project.tubes]);

  const noteById = useMemo(() => new Map((project.notes ?? []).map((n) => [n.id, n])), [project.notes]);

  const geomOf = (ref: PortRef): PortGeom | null => {
    const c = compById.get(ref.component);
    const type = c && types.get(c.typeId);
    if (c && type) return portGeom(room(c, type), type, ref.port);
    const n = noteById.get(ref.component);
    return n ? boxPortGeom(n, ref.port) : null;
  };

  const compShown = (c: ComponentInstance) => showUtility || c.utility !== true;
  const tubeShown = (t: Tube) =>
    showUtility || (t.utility !== true && compById.get(endOn(t.from))?.utility !== true && compById.get(endOn(t.to))?.utility !== true);
  /** Ports that can take a tube now. */
  const portsOf = (c: ComponentInstance, type: ComponentType) => (compShown(c) ? activePorts(c, type).filter((port) => showUtility || !port.aux) : []);

  const tubeGeoms = useMemo(() => {
    const m = new Map<string, { a: PortGeom; b: PortGeom; pts: Pt[] }>();
    for (const t of project.tubes) {
      const from = isLoose(t.from) ? t.from : geomOf(t.from);
      const to = isLoose(t.to) ? t.to : geomOf(t.to);
      if (!from || !to) continue;
      const { a, b } = tubeEnds(from, to, t.waypoints);
      m.set(t.id, { a, b, pts: route(a, b, t.waypoints) });
    }
    return m;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.tubes, compById, noteById, types]);

  const world = (e: { clientX: number; clientY: number }): Pt => {
    const r = svgRef.current!.getBoundingClientRect();
    const v = useStore.getState().view;
    return { x: (e.clientX - r.left - v.x) / v.k, y: (e.clientY - r.top - v.y) / v.k };
  };

  const capture = (e: RPointerEvent) => svgRef.current?.setPointerCapture(e.pointerId);

  const onBackgroundDown = (e: RPointerEvent) => {
    if (e.button !== 0 && e.button !== 1) return;
    capture(e);
    if (e.shiftKey && e.button === 0) {
      drag.current = { kind: 'box', start: world(e) };
      return;
    }
    drag.current = { kind: 'pan', sx: e.clientX, sy: e.clientY, vx: view.x, vy: view.y, moved: false };
  };

  const onMove = (e: RPointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const st = useStore.getState();
    if (d.kind === 'pan') {
      const dx = e.clientX - d.sx;
      const dy = e.clientY - d.sy;
      if (Math.abs(dx) + Math.abs(dy) > 3) d.moved = true;
      if (d.moved) st.setView({ ...st.view, x: d.vx + dx, y: d.vy + dy });
    } else if (d.kind === 'comp') {
      const p = world(e);
      const dx = snap(p.x - d.start.x);
      const dy = snap(p.y - d.start.y);
      if (dx === d.dx && dy === d.dy) return;
      d.dx = dx;
      d.dy = dy;
      if (!d.moved) {
        st.checkpoint();
        d.moved = true;
      }
      const baseComp = new Map(d.base.components.map((c) => [c.id, c]));
      const baseTube = new Map(d.base.tubes.map((t) => [t.id, t]));
      const baseNote = new Map((d.base.notes ?? []).map((n) => [n.id, n]));
      st.update(
        (pr) => ({
          ...pr,
          components: pr.components.map((q) => {
            const b = d.ids.has(q.id) ? baseComp.get(q.id) : undefined;
            return b ? { ...q, x: b.x + dx, y: b.y + dy } : q;
          }),
          ...(pr.notes
            ? {
                notes: pr.notes.map((q) => {
                  const b = d.ids.has(q.id) ? baseNote.get(q.id) : undefined;
                  return b ? { ...q, x: b.x + dx, y: b.y + dy } : q;
                }),
              }
            : {}),
          // Bend points move along when both ends of the tube move.
          tubes: pr.tubes.map((t) => {
            const b = baseTube.get(t.id);
            return b && b.waypoints.length && d.ids.has(endOn(t.from)) && d.ids.has(endOn(t.to))
              ? { ...t, waypoints: b.waypoints.map((w) => ({ x: w.x + dx, y: w.y + dy })) }
              : t;
          }),
        }),
        { record: false },
      );
    } else if (d.kind === 'box') {
      setBox({ a: d.start, b: world(e) });
    } else if (d.kind === 'note') {
      const p = world(e);
      // A text box stays on the grid, so its connection points do.
      const x = d.box ? snap(p.x - d.gx) : Math.round(p.x - d.gx);
      const y = d.box ? snap(p.y - d.gy) : Math.round(p.y - d.gy);
      if (!d.moved) {
        st.checkpoint();
        d.moved = true;
      }
      st.update((pr) => ({ ...pr, notes: (pr.notes ?? []).map((n) => (n.id === d.id ? { ...n, x, y } : n)) }), { record: false });
    } else if (d.kind === 'nresize') {
      const p = world(e);
      const n = (st.project.notes ?? []).find((q) => q.id === d.id);
      if (!n?.box) return;
      const w = Math.max(BOX_MIN, snap(p.x - n.x));
      const h = Math.max(BOX_MIN, snap(p.y - n.y));
      if (w === n.box.w && h === n.box.h) return;
      if (!d.moved) {
        st.checkpoint();
        d.moved = true;
      }
      st.update((pr) => ({ ...pr, notes: (pr.notes ?? []).map((q) => (q.id === d.id && q.box ? { ...q, box: { ...q.box, w, h } } : q)) }), { record: false });
    } else if (d.kind === 'cresize') {
      const p = world(e);
      const c = st.project.components.find((q) => q.id === d.id);
      const type = c && types.get(c.typeId);
      if (!c || !type) return;
      const w = snapSize(p.x - d.left);
      const h = snapSize(p.y - d.top);
      const now = boxSize(room(c, type), type);
      if (w === now.w && h === now.h) return;
      if (!d.moved) {
        st.checkpoint();
        d.moved = true;
      }
      const x = d.left + w / 2;
      const y = d.top + h / 2;
      st.update((pr) => ({ ...pr, components: pr.components.map((q) => (q.id === d.id ? { ...q, x, y, w, h } : q)) }), { record: false });
    } else if (d.kind === 'legend') {
      const p = world(e);
      const legend = { x: Math.round(p.x - d.gx), y: Math.round(p.y - d.gy) };
      if (!d.moved) {
        st.checkpoint();
        d.moved = true;
      }
      st.update((pr) => ({ ...pr, legend }), { record: false });
    } else if (d.kind === 'clegend') {
      const p = world(e);
      const colorLegend = { x: Math.round(p.x - d.gx), y: Math.round(p.y - d.gy) };
      if (!d.moved) {
        st.checkpoint();
        d.moved = true;
      }
      st.update((pr) => ({ ...pr, colorLegend }), { record: false });
    } else if (d.kind === 'wp') {
      const p = world(e);
      const pt = { x: snap(p.x), y: snap(p.y) };
      if (!d.moved) {
        st.checkpoint();
        d.moved = true;
      }
      st.update(
        (pr) => ({
          ...pr,
          tubes: pr.tubes.map((t) => (t.id === d.tubeId ? { ...t, waypoints: t.waypoints.map((w, i) => (i === d.index ? pt : w)) } : t)),
        }),
        { record: false },
      );
    } else if (d.kind === 'seg') {
      const p = world(e);
      const pos = snap(d.pts[d.seg].x === d.pts[d.seg + 1].x ? p.x : p.y);
      const waypoints = pos === d.pos ? null : moveSegment(d.a, d.b, d.pts, d.seg, pos);
      if (!waypoints) return;
      d.pos = pos;
      if (!d.moved) {
        st.checkpoint();
        d.moved = true;
      }
      st.update((pr) => ({ ...pr, tubes: pr.tubes.map((t) => (t.id === d.tubeId ? { ...t, waypoints } : t)) }), { record: false });
    } else if (d.kind === 'clabel') {
      if (!d.moved && Math.abs(e.clientX - d.sx) + Math.abs(e.clientY - d.sy) <= 3) return;
      const p = world(e);
      const labelOffset = { dx: Math.round(p.x - d.gx), dy: Math.round(p.y - d.gy) };
      if (!d.moved) {
        st.checkpoint();
        d.moved = true;
      }
      st.update((pr) => ({ ...pr, components: pr.components.map((q) => (q.id === d.id ? { ...q, labelOffset } : q)) }), { record: false });
    } else if (d.kind === 'label') {
      if (!d.moved && Math.abs(e.clientX - d.sx) + Math.abs(e.clientY - d.sy) <= 3) return;
      const p = world(e);
      const at = { x: p.x - d.gx, y: p.y - d.gy };
      const n = nearestOnPath(d.pts, at);
      const label = { t: n.t, dx: Math.round(at.x - n.x), dy: Math.round(at.y - n.y) };
      if (!d.moved) {
        st.checkpoint();
        d.moved = true;
      }
      st.update((pr) => ({ ...pr, tubes: pr.tubes.map((t) => (t.id === d.tubeId ? { ...t, label } : t)) }), { record: false });
    } else if (d.kind === 'end') {
      if (!d.moved && Math.abs(e.clientX - d.sx) + Math.abs(e.clientY - d.sy) <= 3) return;
      const p = world(e);
      const pt = { x: snap(p.x), y: snap(p.y) };
      const end = st.project.tubes.find((t) => t.id === d.tubeId)?.[d.side];
      if (end && isLoose(end) && end.x === pt.x && end.y === pt.y) return;
      if (!d.moved) {
        st.checkpoint();
        d.moved = true;
      }
      st.setTubeEnd(d.tubeId, d.side, pt, false);
    } else {
      setPreview({ from: d.start, to: world(e) });
    }
  };

  /** The free port nearest to p within snapping distance, on any component or text box but `skip`. */
  const nearestFreePort = (p: Pt, skip: string): PortRef | null => {
    let best: PortRef | null = null;
    let bestDist = PORT_SNAP;
    for (const c of project.components) {
      if (c.id === skip) continue;
      const type = types.get(c.typeId);
      if (!type) continue;
      for (const port of portsOf(c, type)) {
        const ref = { component: c.id, port: port.id };
        if (occupied.has(portKey(ref))) continue;
        const g = portGeom(room(c, type), type, port.id)!;
        const dist = Math.hypot(g.hx - p.x, g.hy - p.y);
        if (dist < bestDist) {
          bestDist = dist;
          best = ref;
        }
      }
    }
    for (const n of project.notes ?? []) {
      if (!n.box?.ports || n.id === skip) continue;
      for (const port of BOX_PORTS) {
        const ref = { component: n.id, port: port.id };
        if (occupied.has(portKey(ref))) continue;
        const g = boxPortGeom(n, port.id)!;
        const dist = Math.hypot(g.x - p.x, g.y - p.y);
        if (dist < bestDist) {
          bestDist = dist;
          best = ref;
        }
      }
    }
    return best;
  };

  const onUp = (e: RPointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (svgRef.current?.hasPointerCapture(e.pointerId)) svgRef.current.releasePointerCapture(e.pointerId);
    if (!d) return;
    const st = useStore.getState();
    if (d.kind === 'pan' && !d.moved) st.select(null);
    if (d.kind === 'box') {
      setBox(null);
      const p = world(e);
      const [x0, x1] = [Math.min(d.start.x, p.x), Math.max(d.start.x, p.x)];
      const [y0, y1] = [Math.min(d.start.y, p.y), Math.max(d.start.y, p.y)];
      const inside = (x: number, y: number) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
      st.setMulti([
        ...project.components.filter((c) => compShown(c) && inside(c.x, c.y)).map((c) => c.id),
        // A text box counts by its middle, a plain text by where it starts.
        ...(project.notes ?? []).filter((n) => (n.box ? inside(n.x + n.box.w / 2, n.y + n.box.h / 2) : inside(n.x, n.y))).map((n) => n.id),
      ]);
    }
    if (d.kind === 'tube') {
      setPreview(null);
      const best = nearestFreePort(world(e), d.from.component);
      if (best) st.addTube(d.from, best);
    }
    if (d.kind === 'end' && d.moved) {
      // Dropped on a free port the end connects there; anywhere else it stays loose where it was dropped.
      const t = st.project.tubes.find((q) => q.id === d.tubeId);
      const best = t && nearestFreePort(world(e), endOn(t[d.side === 'from' ? 'to' : 'from']));
      if (best) st.setTubeEnd(d.tubeId, d.side, best, false);
    }
  };

  const onWheel = (e: React.WheelEvent) => {
    const r = svgRef.current!.getBoundingClientRect();
    const mx = e.clientX - r.left;
    const my = e.clientY - r.top;
    const k = Math.min(4, Math.max(0.2, view.k * Math.exp(-e.deltaY * 0.0015)));
    const f = k / view.k;
    useStore.getState().setView({ k, x: mx - (mx - view.x) * f, y: my - (my - view.y) * f });
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const typeId = e.dataTransfer.getData('text/plain');
    if (!typeId) return;
    const p = world(e);
    // The "Add text" button can be dragged onto the canvas too; the text starts at the drop point.
    if (typeId === NOTE_DRAG) useStore.getState().addNote(p.x, p.y + NOTE_SIZE);
    else useStore.getState().addComponent(typeId, p.x, p.y);
  };

  const addWaypoint = (t: Tube, e: { clientX: number; clientY: number }) => {
    const g = tubeGeoms.get(t.id);
    if (!g) return;
    const p = world(e);
    const pt = { x: snap(p.x), y: snap(p.y) };
    const index = bestWaypointIndex(g.a, g.b, t.waypoints, pt);
    useStore.getState().patchTube(t.id, { waypoints: [...t.waypoints.slice(0, index), pt, ...t.waypoints.slice(index)] });
  };

  // Legend sits under the drawing until the user drags it, and is part of the export.
  const usedMaterials = project.materials.filter((m) => project.tubes.some((t) => t.materialId === m.id && tubeShown(t)));
  let legendX = 0;
  let legendY = 0;
  if (project.components.length) {
    legendX = Infinity;
    legendY = -Infinity;
    for (const c of project.components) {
      const type = types.get(c.typeId);
      if (!type) continue;
      const s = size(room(c, type), type);
      legendX = Math.min(legendX, c.x - s.w / 2);
      legendY = Math.max(legendY, c.y + s.h / 2);
    }
    legendY += 50;
  }
  if (project.legend) {
    legendX = project.legend.x;
    legendY = project.legend.y;
  }
  // The color legend goes beside the tubing legend until the user drags it.
  // Without the background colors the legend has nothing to explain.
  const colorRows = hide.has('colorLegend') || hide.has('boxColors') ? [] : colorLegend(project);
  const colorTitle = project.colorTitle?.trim();
  const tubingShown = usedMaterials.length > 0 && !hide.has('legend');
  const colorX = project.colorLegend?.x ?? legendX + (tubingShown ? 220 : 0);
  const colorY = project.colorLegend?.y ?? legendY;
  const colorTop = colorTitle ? 16 : 0;

  /** The circle on a free port, from which a tube is drawn. */
  const handle = (ref: PortRef, g: PortGeom, aux?: string) => (
    <circle
      key={portKey(ref)}
      cx={g.hx}
      cy={g.hy}
      r={4.5}
      fill="#ffffff"
      stroke={aux ? '#6a7482' : ACCENT}
      strokeWidth={1.5}
      style={{ cursor: 'crosshair' }}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.stopPropagation();
        capture(e);
        drag.current = { kind: 'tube', from: ref, start: { x: g.x, y: g.y } };
      }}
    >
      {aux && <title>{aux === 'vacuum' ? 'Vacuum' : aux === 'air' ? 'Compressed air' : 'Exhaust'}</title>}
    </circle>
  );

  const renderNote = (n: Note) => {
    const b = n.box;
    const lines = n.text.split('\n');
    const lineHeight = n.size * 1.25;
    const selected = multi.includes(n.id);
    const single = selection?.kind === 'note' && selection.id === n.id;
    const centered = !!b && b.align !== 'topleft';
    // Text of a box: in its middle, or in its top left corner.
    const tx = !b ? n.x : centered ? n.x + b.w / 2 : n.x + 8;
    const ty = !b ? n.y : centered ? n.y + b.h / 2 - ((lines.length - 1) * lineHeight) / 2 + n.size * 0.35 : n.y + n.size + 6;
    return (
      <g
        key={n.id}
        style={{ cursor: 'move', userSelect: 'none' }}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.stopPropagation();
          const st = useStore.getState();
          if (e.shiftKey) {
            st.toggleMulti(n.id);
            return;
          }
          capture(e);
          const p = world(e);
          // Pressing one of several selected things keeps the selection, so they move together.
          if (multi.length > 1 && multi.includes(n.id)) {
            drag.current = { kind: 'comp', ids: new Set(multi), start: p, base: st.project, dx: 0, dy: 0, moved: false };
            return;
          }
          st.select({ kind: 'note', id: n.id });
          drag.current = { kind: 'note', id: n.id, gx: p.x - n.x, gy: p.y - n.y, box: !!b, moved: false };
        }}
      >
        {b && (
          <>
            <rect x={n.x} y={n.y} width={b.w} height={b.h} fill={hide.has('boxColors') ? 'none' : (b.fill ?? 'none')} fillOpacity={b.opacity ?? 1} stroke={b.stroke ?? 'none'} strokeWidth={1.4} />
            {/* A box without a background is grabbed by its edge, so the drawing inside it stays in reach. */}
            <rect data-editor x={n.x} y={n.y} width={b.w} height={b.h} fill="none" stroke="transparent" strokeWidth={10} pointerEvents="stroke" />
          </>
        )}
        <text x={tx} y={ty} textAnchor={centered ? 'middle' : 'start'} fontFamily={FONT} fontSize={n.size} fontWeight={n.size >= 16 ? 'bold' : 'normal'} fill="#000000">
          {lines.map((l, i) => (
            <tspan key={i} x={tx} dy={i === 0 ? 0 : lineHeight}>
              {l || ' '}
            </tspan>
          ))}
        </text>
        {selected && (
          <rect
            data-editor
            x={b ? n.x - 4 : n.x - 5}
            y={b ? n.y - 4 : n.y - n.size - 3}
            width={b ? b.w + 8 : Math.max(...lines.map((l) => l.length), 2) * n.size * 0.58 + 10}
            height={b ? b.h + 8 : lines.length * lineHeight + 8}
            fill="none"
            stroke={ACCENT}
            strokeWidth={1.5}
            strokeDasharray="5 3"
            pointerEvents="none"
          />
        )}
        {single && b && (
          <rect
            data-editor
            x={n.x + b.w - 5}
            y={n.y + b.h - 5}
            width={10}
            height={10}
            fill="#ffffff"
            stroke={ACCENT}
            strokeWidth={1.5}
            style={{ cursor: 'nwse-resize' }}
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              e.stopPropagation();
              capture(e);
              drag.current = { kind: 'nresize', id: n.id, moved: false };
            }}
          />
        )}
      </g>
    );
  };

  return (
    <svg
      ref={svgRef}
      className="canvas"
      onPointerMove={(e) => (placingNote ? setGhost(world(e)) : onMove(e))}
      onPointerLeave={() => setGhost(null)}
      onPointerUp={onUp}
      onWheel={onWheel}
      onDragOver={(e) => e.preventDefault()}
      onDrop={onDrop}
    >
      <defs data-editor>
        <pattern id="grid" width={20} height={20} patternUnits="userSpaceOnUse">
          <circle cx={1} cy={1} r={1} fill="#dfe3e8" />
        </pattern>
      </defs>
      <g id="world" transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
        {/* Draws the icons in grays in black and white; part of the export. */}
        <defs>
          <filter id={ICON_GRAY}>
            <feColorMatrix type="saturate" values="0" />
          </filter>
        </defs>
        <rect data-editor x={-20000} y={-20000} width={40000} height={40000} fill="url(#grid)" onPointerDown={onBackgroundDown} />

        {/* Text boxes lie under the drawing, so a box with a background can frame a part of it. */}
        {(project.notes ?? []).filter((n) => n.box).map(renderNote)}

        {project.tubes.map((t) => {
          const g = tubeGeoms.get(t.id);
          if (!g || !tubeShown(t)) return null;
          const material = project.materials.find((m) => m.id === t.materialId);
          const sw = theme.tubeWidth(t.diameter);
          const color = theme.tubeColor(material);
          const path = pathD(g.pts, project.curved === true);
          const selected = selection?.kind === 'tube' && selection.id === t.id;
          const q = sol.flows[t.id];
          const seg = longestSegment(g.pts);
          const horizontal = Math.abs(seg.ux) >= Math.abs(seg.uy);
          // A line to an outlet with a flow of unknown size still has a direction.
          const direction = q === null ? (sol.excess[t.id] ?? 0) : Math.sign(q);
          const angle = (Math.atan2(seg.uy, seg.ux) * 180) / Math.PI + (direction < 0 ? 180 : 0);
          const flowText = q === null ? (sol.excess[t.id] ? 'excess' : '?') : `${formatNumber(q)} ${theme.flowUnit}`;
          // A supply line without a set flow says nothing with "0 L/min".
          const flowShown = showFlow && !(t.utility === true && q === 0);
          const lengthShown = showLength && t.length !== null;
          const detail = [flowShown ? flowText : '', lengthShown ? formatIn('length', t.units?.length, t.length as number, theme.name === 'publication') : ''].filter(Boolean).join(', ');
          const halo = { stroke: '#ffffff', strokeWidth: 3, paintOrder: 'stroke', strokeLinejoin: 'round' as const };
          // A text the user has placed keeps its spot along the path; otherwise it sits at the longest section.
          const placed = t.label ? pointAt(g.pts, t.label.t) : null;
          const centered = placed !== null || horizontal;
          const tx = placed ? placed.x + t.label!.dx : horizontal ? seg.x : seg.x + sw / 2 + 7;
          const ty = placed ? placed.y + t.label!.dy : horizontal ? seg.y - sw / 2 - 6 : seg.y + 4;
          return (
            <g key={t.id}>
              {selected && (
                <path data-editor d={path} fill="none" stroke={ACCENT} strokeOpacity={0.3} strokeWidth={sw + 10} strokeLinecap="round" strokeLinejoin="round" />
              )}
              <path d={path} fill="none" stroke={color} strokeWidth={sw} strokeDasharray={theme.tubeDash(material)} strokeLinejoin="round" />
              {/* one hit area per section: middle sections can be dragged sideways */}
              {g.pts.slice(1).map((p, i) => {
                const o = g.pts[i];
                const movable = i >= 1 && i <= g.pts.length - 3;
                const vertical = o.x === p.x;
                return (
                  <line
                    data-editor
                    key={i}
                    x1={o.x}
                    y1={o.y}
                    x2={p.x}
                    y2={p.y}
                    stroke="transparent"
                    strokeWidth={14}
                    strokeLinecap="round"
                    pointerEvents="stroke"
                    style={{ cursor: movable ? (vertical ? 'ew-resize' : 'ns-resize') : 'pointer' }}
                    onPointerDown={(e) => {
                      if (e.button !== 0) return;
                      e.stopPropagation();
                      useStore.getState().select({ kind: 'tube', id: t.id });
                      // Pointer capture retargets dblclick, so a double press is detected here.
                      const now = Date.now();
                      const key = `seg:${t.id}`;
                      if (lastWaypointPress.current.key === key && now - lastWaypointPress.current.t < 350) {
                        lastWaypointPress.current = { key: '', t: 0 };
                        addWaypoint(t, e);
                        return;
                      }
                      lastWaypointPress.current = { key, t: now };
                      if (!movable) return;
                      capture(e);
                      drag.current = { kind: 'seg', tubeId: t.id, a: g.a, b: g.b, pts: g.pts, seg: i, pos: vertical ? o.x : o.y, moved: false };
                    }}
                  />
                );
              })}
              {direction !== 0 && !hide.has('arrows') && (
                <path d="M-6 -4.5L5 0L-6 4.5Z" fill={color} transform={`translate(${seg.x} ${seg.y}) rotate(${angle}) scale(${1 + sw / 8})`} />
              )}
              <g fontFamily={FONT} fontSize={10} textAnchor={centered ? 'middle' : 'start'} display={showId || detail ? undefined : 'none'}>
                <text
                  x={tx}
                  y={ty}
                  fill="#000000"
                  {...halo}
                  style={{ cursor: 'move', userSelect: 'none' }}
                  onPointerDown={(e) => {
                    if (e.button !== 0) return;
                    e.stopPropagation();
                    capture(e);
                    useStore.getState().select({ kind: 'tube', id: t.id });
                    const box = e.currentTarget.getBBox();
                    const p = world(e);
                    // Placed text is centered, so the grab point is measured from the middle of the text.
                    drag.current = { kind: 'label', tubeId: t.id, pts: g.pts, gx: p.x - (box.x + box.width / 2), gy: p.y - ty, sx: e.clientX, sy: e.clientY, moved: false };
                  }}
                >
                  {showId && <tspan fontWeight="bold">{t.name}</tspan>}
                  {showId && detail ? ' ' : ''}
                  {detail}
                </text>
              </g>
              {selected &&
                t.waypoints.map((w, i) => (
                  <rect
                    data-editor
                    key={i}
                    x={w.x - 5}
                    y={w.y - 5}
                    width={10}
                    height={10}
                    fill="#ffffff"
                    stroke={ACCENT}
                    strokeWidth={1.5}
                    style={{ cursor: 'move' }}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      // Pointer capture retargets dblclick, so a double press is detected here.
                      const now = Date.now();
                      const key = `${t.id}:${i}`;
                      if (lastWaypointPress.current.key === key && now - lastWaypointPress.current.t < 350) {
                        useStore.getState().patchTube(t.id, { waypoints: t.waypoints.filter((_, j) => j !== i) });
                        return;
                      }
                      lastWaypointPress.current = { key, t: now };
                      capture(e);
                      drag.current = { kind: 'wp', tubeId: t.id, index: i, moved: false };
                    }}
                  />
                ))}
            </g>
          );
        })}

        {project.components.map((c) => {
          const type = types.get(c.typeId);
          if (!type || !compShown(c)) return null;
          const s = size(room(c, type), type);
          const selected = multi.includes(c.id);
          const warned = sol.warnings.some((w) => w.componentId === c.id);
          return (
            <g
              key={c.id}
              style={{ cursor: 'move' }}
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                e.stopPropagation();
                const st = useStore.getState();
                if (e.shiftKey) {
                  st.toggleMulti(c.id);
                  return;
                }
                capture(e);
                // Pressing one of several selected components keeps the selection, so they move together.
                const group = multi.length > 1 && multi.includes(c.id);
                if (!group) st.select({ kind: 'component', id: c.id });
                drag.current = { kind: 'comp', ids: new Set(group ? multi : [c.id]), start: world(e), base: st.project, dx: 0, dy: 0, moved: false };
              }}
            >
              {/* invisible hit area so thin symbols are easy to grab */}
              <rect data-editor x={c.x - s.w / 2} y={c.y - s.h / 2} width={s.w} height={s.h} fill="transparent" />
              <ComponentSymbol
                comp={room(c, type)}
                type={type}
                sol={sol}
                theme={theme}
                alert={warned && type.kind === 'psm'}
                hide={hide}
                onLabelDown={(e) => {
                  if (e.button !== 0) return;
                  e.stopPropagation();
                  capture(e);
                  useStore.getState().select({ kind: 'component', id: c.id });
                  const p = world(e);
                  drag.current = { kind: 'clabel', id: c.id, gx: p.x - (c.labelOffset?.dx ?? 0), gy: p.y - (c.labelOffset?.dy ?? 0), sx: e.clientX, sy: e.clientY, moved: false };
                }}
              />
              {/* Ports of an instrument: an arrowhead at the box for the direction, and with the utility ports shown, the name. */}
              {type.category === 'Instruments' &&
                type.shape === 'box' &&
                type.ports.map((port) => {
                  const kind = port.aux ?? (type.behavior !== 'instrument' ? null : port.id === 'in' ? 'inlet' : port.id === 'exhaust' ? 'exhaust' : null);
                  // An extra port that is not in use shows only with the utility ports.
                  const free = !occupied.has(portKey({ component: c.id, port: port.id }));
                  if (!kind || (port.aux && !showUtility && free)) return null;
                  const g = portGeom(room(c, type), type, port.id)!;
                  // On a free port the arrowhead sits clear of the handle.
                  const gap = free ? 6 : 0;
                  // Of two ports on one side, the first has its name on the left.
                  const left = g.dy !== 0 && g.x < c.x;
                  const inward = kind === 'inlet' || kind === 'air';
                  const angle = (Math.atan2(inward ? -g.dy : g.dy, inward ? -g.dx : g.dx) * 180) / Math.PI;
                  const vertical = g.dy !== 0;
                  return (
                    <g key={port.id} pointerEvents="none">
                      <path d="M-8 -4.5L0 0L-8 4.5Z" fill="#000000" transform={`translate(${g.x + g.dx * (gap + (inward ? 0 : 8))} ${g.y + g.dy * (gap + (inward ? 0 : 8))}) rotate(${angle})`} />
                      {showUtility && (
                        <text
                          x={vertical ? g.x + (left ? -7 : 7) : g.x + g.dx * 4}
                          y={vertical ? g.y + g.dy * 12 + 3 : g.y + 14}
                          textAnchor={(vertical ? !left : g.dx > 0) ? 'start' : 'end'}
                          fontFamily={FONT}
                          fontSize={9}
                          fill="#333333"
                        >
                          {kind}
                        </text>
                      )}
                    </g>
                  );
                })}
              {(selected || warned) && (
                <rect
                  data-editor
                  x={c.x - s.w / 2 - 6}
                  y={c.y - s.h / 2 - 6}
                  width={s.w + 12}
                  height={s.h + 12}
                  fill="none"
                  stroke={selected ? ACCENT : '#dc2626'}
                  strokeWidth={1.5}
                  strokeDasharray="5 3"
                  pointerEvents="none"
                />
              )}
              {type.shape === 'box' && selection?.kind === 'component' && selection.id === c.id && multi.length <= 1 && (
                <rect
                  data-editor
                  x={c.x + s.w / 2 - 5}
                  y={c.y + s.h / 2 - 5}
                  width={10}
                  height={10}
                  fill="#ffffff"
                  stroke={ACCENT}
                  strokeWidth={1.5}
                  style={{ cursor: 'nwse-resize' }}
                  onPointerDown={(e) => {
                    if (e.button !== 0) return;
                    e.stopPropagation();
                    capture(e);
                    drag.current = { kind: 'cresize', id: c.id, left: c.x - s.w / 2, top: c.y - s.h / 2, moved: false };
                  }}
                >
                  <title>Drag to resize</title>
                </rect>
              )}
            </g>
          );
        })}

        {(project.notes ?? []).filter((n) => !n.box).map(renderNote)}

        <g data-editor>
          {box && (
            <rect
              x={Math.min(box.a.x, box.b.x)}
              y={Math.min(box.a.y, box.b.y)}
              width={Math.abs(box.b.x - box.a.x)}
              height={Math.abs(box.b.y - box.a.y)}
              fill={ACCENT}
              fillOpacity={0.08}
              stroke={ACCENT}
              strokeDasharray="4 3"
              pointerEvents="none"
            />
          )}
          {project.components.map((c) => {
            const type: ComponentType | undefined = types.get(c.typeId);
            if (!type) return null;
            return portsOf(c, type).map((port) => {
              const ref = { component: c.id, port: port.id };
              return occupied.has(portKey(ref)) ? null : handle(ref, portGeom(room(c, type), type, port.id)!, port.aux);
            });
          })}
          {(project.notes ?? []).map((n) =>
            !n.box?.ports
              ? null
              : BOX_PORTS.map((port) => {
                  const ref = { component: n.id, port: port.id };
                  return occupied.has(portKey(ref)) ? null : handle(ref, boxPortGeom(n, port.id)!);
                }),
          )}
          {/* Ends of the selected tube can be dragged off their ports; a loose end always shows, so it can be put back. */}
          {project.tubes.map((t) => {
            const g = tubeGeoms.get(t.id);
            if (!g || !tubeShown(t)) return null;
            const selected = selection?.kind === 'tube' && selection.id === t.id;
            return (['from', 'to'] as const).map((side) => {
              const loose = isLoose(t[side]);
              if (!loose && !selected) return null;
              const at = side === 'from' ? g.a : g.b;
              return (
                <circle
                  key={`${t.id}:${side}`}
                  cx={at.hx}
                  cy={at.hy}
                  r={5}
                  fill={loose ? '#ffffff' : ACCENT}
                  stroke={loose ? '#dc2626' : '#ffffff'}
                  strokeWidth={1.5}
                  style={{ cursor: 'grab' }}
                  onPointerDown={(e) => {
                    if (e.button !== 0) return;
                    e.stopPropagation();
                    capture(e);
                    useStore.getState().select({ kind: 'tube', id: t.id });
                    drag.current = { kind: 'end', tubeId: t.id, side, sx: e.clientX, sy: e.clientY, moved: false };
                  }}
                >
                  <title>{loose ? 'Loose end: drag it onto a free port to connect it' : 'Drag this end off the port to disconnect it'}</title>
                </circle>
              );
            });
          })}
          {preview && (
            <line x1={preview.from.x} y1={preview.from.y} x2={preview.to.x} y2={preview.to.y} stroke={ACCENT} strokeWidth={2} strokeDasharray="5 4" pointerEvents="none" />
          )}
        </g>

        {usedMaterials.length > 0 && !hide.has('legend') && (
          <g
            fontFamily={FONT}
            fontSize={10}
            fill="#000000"
            transform={`translate(${legendX} ${legendY})`}
            style={{ cursor: 'move', userSelect: 'none' }}
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              e.stopPropagation();
              capture(e);
              const p = world(e);
              drag.current = { kind: 'legend', gx: p.x - legendX, gy: p.y - legendY, moved: false };
            }}
          >
            {/* Makes the gaps between the lines of the legend grabbable. */}
            <rect data-editor x={-6} y={-14} width={190} height={16 + usedMaterials.length * 16 + 26} fill="transparent" />
            <text x={0} y={0} fontWeight="bold">
              Tubing
            </text>
            {usedMaterials.map((m, i) => (
              <g key={m.id} transform={`translate(0 ${16 + i * 16})`}>
                <line x1={0} y1={-3} x2={40} y2={-3} stroke={theme.tubeColor(m)} strokeWidth={theme.name === 'working' ? 4 : 2} strokeDasharray={theme.tubeDash(m)} />
                <text x={48} y={0}>
                  {m.name}
                </text>
              </g>
            ))}
            <text x={0} y={16 + usedMaterials.length * 16 + 4} fill="#555555">
              Line width scales with inner diameter
            </text>
          </g>
        )}

        {colorRows.length > 0 && (
          <g
            fontFamily={FONT}
            fontSize={10}
            fill="#000000"
            transform={`translate(${colorX} ${colorY})`}
            style={{ cursor: 'move', userSelect: 'none' }}
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              e.stopPropagation();
              capture(e);
              const p = world(e);
              drag.current = { kind: 'clegend', gx: p.x - colorX, gy: p.y - colorY, moved: false };
            }}
          >
            {/* Makes the gaps between the lines of the legend grabbable. */}
            <rect data-editor x={-6} y={-14} width={190} height={colorTop + colorRows.length * 16 + 6} fill="transparent" />
            {colorTitle && (
              <text x={0} y={0} fontWeight="bold">
                {colorTitle}
              </text>
            )}
            {colorRows.map((r, i) => (
              <g key={r.key} transform={`translate(0 ${colorTop + i * 16})`}>
                <rect x={0} y={-10} width={24} height={12} fill={r.key} stroke="#000000" strokeWidth={0.8} />
                <text x={32} y={0}>
                  {r.name}
                </text>
              </g>
            ))}
          </g>
        )}

        {/* While placing a text, a click anywhere puts it there, even on top of components. */}
        {placingNote && (
          <g data-editor>
            <rect
              x={-20000}
              y={-20000}
              width={40000}
              height={40000}
              fill="transparent"
              style={{ cursor: 'crosshair' }}
              onPointerDown={(e) => {
                e.stopPropagation();
                if (e.button !== 0) return useStore.getState().setPlacingNote(false);
                const p = world(e);
                useStore.getState().addNote(p.x, p.y + NOTE_SIZE);
                setGhost(null);
              }}
            />
            {ghost && (
              <g pointerEvents="none">
                <line x1={ghost.x} y1={ghost.y - 8} x2={ghost.x} y2={ghost.y + NOTE_SIZE + 4} stroke={ACCENT} strokeWidth={1} />
                <line x1={ghost.x - 8} y1={ghost.y} x2={ghost.x + 8} y2={ghost.y} stroke={ACCENT} strokeWidth={1} />
                <text x={ghost.x + 2} y={ghost.y + NOTE_SIZE} fontFamily={FONT} fontSize={NOTE_SIZE} fill={ACCENT} fillOpacity={0.7}>
                  Text
                </text>
              </g>
            )}
          </g>
        )}
      </g>
    </svg>
  );
}
