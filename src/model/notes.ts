import { snap, type PortGeom } from './geometry';
import { isLoose, type ComponentType, type Note, type PortDef, type Project, type Side, type TubeEnd } from './types';

/** Type id of the stand-in component the solver uses for a text box with tubes on it. */
export const BOX_TYPE_ID = '__box';

const DIR: Record<Side, [number, number]> = { left: [-1, 0], top: [0, -1], right: [1, 0], bottom: [0, 1] };

/** Three connection points on each side of a text box. */
export const BOX_PORTS: PortDef[] = (['left', 'top', 'right', 'bottom'] as Side[]).flatMap((side) =>
  [0.25, 0.5, 0.75].map((offset, i) => ({ id: `${side[0]}${i + 1}`, side, offset })),
);

/** A text box takes or gives whatever its tubes require, like an open end. */
export const BOX_TYPE: ComponentType = {
  id: BOX_TYPE_ID, name: 'Text box', category: 'Flow', behavior: 'boundary', shape: 'box', width: 0, height: 0, ports: BOX_PORTS, params: {}, hidden: true,
};

/** A text box set to be an inlet: a source of sample air with the concentrations set on it. */
export const BOX_INLET_TYPE: ComponentType = { ...BOX_TYPE, id: '__boxin', name: 'Text box (inlet)', behavior: 'inlet' };
/** A text box set to be an outlet. */
export const BOX_OUTLET_TYPE: ComponentType = { ...BOX_TYPE, id: '__boxout', name: 'Text box (outlet)', behavior: 'vent' };

/** A text box the flow passes through: what enters through its tubes leaves through the others, like a splitter. */
export const BOX_THROUGH_TYPE: ComponentType = { ...BOX_TYPE, id: '__boxthrough', name: 'Text box (pass-through)', behavior: 'junction' };

/** Stand-in type for a text box in the flow calculation, by its role. */
export const boxType = (role: string | undefined): ComponentType =>
  role === 'inlet' ? BOX_INLET_TYPE : role === 'outlet' ? BOX_OUTLET_TYPE : role === 'through' ? BOX_THROUGH_TYPE : BOX_TYPE;

/** Smallest text box, so its connection points stay apart. */
export const BOX_MIN = 40;

export function boxPortGeom(note: Note, portId: string): PortGeom | null {
  const b = note.box;
  const p = BOX_PORTS.find((q) => q.id === portId);
  if (!b || !p) return null;
  const [dx, dy] = DIR[p.side];
  // Along the side the point is put on the grid, so a tube to a component on the grid is straight.
  const x = dx !== 0 ? note.x + (dx > 0 ? b.w : 0) : snap(note.x + p.offset * b.w);
  const y = dy !== 0 ? note.y + (dy > 0 ? b.h : 0) : snap(note.y + p.offset * b.h);
  return { x, y, dx, dy, hx: x, hy: y };
}

export const noteLabel = (n: Note) => n.text.split('\n')[0].trim() || 'Text box';

/** Name of what a tube ends on: a component, a text box, or nothing. */
export function endLabel(project: Project, end: TubeEnd): string {
  if (isLoose(end)) return 'loose end';
  const id = end.component;
  const c = project.components.find((q) => q.id === id);
  if (c) return c.label;
  const n = project.notes?.find((q) => q.id === id);
  return n ? noteLabel(n) : '?';
}
