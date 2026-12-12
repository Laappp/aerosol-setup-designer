/**
 * Units a value can be entered in. A value is always stored in the first unit of its quantity;
 * the unit the user chose is stored beside it, so the field and the drawing show the value in that unit.
 */

export type Quantity = 'flow' | 'length' | 'diameter' | 'size' | 'cut' | 'temp' | 'volume' | 'time' | 'number' | 'mass';

export interface Unit {
  id: string;
  /** Value in the stored unit from a value in this one. */
  toBase(v: number): number;
  fromBase(v: number): number;
  /** How the publication theme writes the unit. */
  pub?: string;
}

const scale = (id: string, f: number, pub?: string): Unit => ({ id, toBase: (v) => v * f, fromBase: (v) => v / f, ...(pub ? { pub } : {}) });

export const UNITS: Record<Quantity, Unit[]> = {
  flow: [scale('L/min', 1, 'L min⁻¹'), scale('mL/min', 0.001, 'mL min⁻¹'), scale('m³/h', 1000 / 60, 'm³ h⁻¹')],
  length: [scale('cm', 1), scale('mm', 0.1), scale('m', 100), scale('in', 2.54), scale('ft', 30.48)],
  diameter: [scale('mm', 1), scale('in', 25.4)],
  size: [scale('nm', 1), scale('µm', 1000)],
  cut: [scale('µm', 1), scale('nm', 0.001)],
  temp: [
    scale('°C', 1),
    { id: 'K', toBase: (v) => v - 273.15, fromBase: (v) => v + 273.15 },
    { id: '°F', toBase: (v) => ((v - 32) * 5) / 9, fromBase: (v) => (v * 9) / 5 + 32 },
  ],
  volume: [scale('mL', 1), scale('L', 1000)],
  time: [scale('s', 1), scale('min', 60), scale('h', 3600)],
  number: [scale('#/cm³', 1, 'cm⁻³'), scale('#/L', 0.001, 'L⁻¹'), scale('#/m³', 1e-6, 'm⁻³')],
  mass: [scale('µg/m³', 1, 'µg m⁻³'), scale('mg/m³', 1000, 'mg m⁻³'), scale('ng/m³', 0.001, 'ng m⁻³')],
};

/** Rounds away the noise of a conversion, so 2.5 m does not come back as 2.4999999999999996. */
const clean = (v: number) => +v.toPrecision(12);

/** The unit chosen for a value, or the stored unit when none is chosen or the choice is not one of the quantity. */
export function unitOf(q: Quantity, chosen: string | undefined): Unit {
  return UNITS[q].find((u) => u.id === chosen) ?? UNITS[q][0];
}

export const toBase = (q: Quantity, unit: string | undefined, v: number) => clean(unitOf(q, unit).toBase(v));
export const fromBase = (q: Quantity, unit: string | undefined, v: number) => clean(unitOf(q, unit).fromBase(v));

/** Name of the chosen unit as the drawing writes it. */
export function unitLabel(q: Quantity, unit: string | undefined, publication = false): string {
  const u = unitOf(q, unit);
  return publication && u.pub ? u.pub : u.id;
}

/** A stored value as text in the chosen unit, for the drawing; `format` writes the number. */
export function formatIn(q: Quantity, unit: string | undefined, v: number, publication = false, format = (x: number) => String(+x.toPrecision(3))): string {
  return `${format(fromBase(q, unit, v))} ${unitLabel(q, unit, publication)}`;
}
