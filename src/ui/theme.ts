import type { Material } from '../model/types';
import type { ThemeName } from '../store';

export interface Theme {
  name: ThemeName;
  flowUnit: string;
  tubeColor(m: Material | undefined): string;
  tubeDash(m: Material | undefined): string | undefined;
  tubeWidth(diameterMm: number): number;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Information on the drawing that the user can switch off. The keys are stored in Project.hide. */
/** A ticked option shows its information; with `invert`, ticking hides it. */
export const DISPLAY_OPTIONS: { key: string; label: string; invert?: boolean }[] = [
  { key: 'tubeId', label: 'Tube IDs' },
  { key: 'tubeFlow', label: 'Tube flows' },
  { key: 'tubeLength', label: 'Tube lengths' },
  { key: 'arrows', label: 'Flow arrows on tubes' },
  { key: 'model', label: 'Instrument make and model' },
  { key: 'compFlow', label: 'Flows and settings of components' },
  { key: 'size', label: 'Cut-off size and size range' },
  { key: 'dr', label: 'Dilution ratio at instruments' },
  { key: 'legend', label: 'Tubing legend' },
  { key: 'icons', label: 'Instrument icons' },
  { key: 'colorLegend', label: 'Color legend' },
  /** Black and white: boxes and text boxes are drawn without their background colors, and the color legend goes. */
  { key: 'boxColors', label: 'B/W', invert: true },
  { key: 'utility', label: 'Utility ports, lines and parts' },
];

export const FONT = 'Arial, Helvetica, sans-serif';
export const ACCENT = '#2563eb';

export const THEMES: Record<ThemeName, Theme> = {
  /** On-screen theme: material shown by color. */
  working: {
    name: 'working',
    flowUnit: 'L/min',
    tubeColor: (m) => m?.color ?? '#000000',
    tubeDash: () => undefined,
    tubeWidth: (d) => clamp(d * 0.75, 1.5, 9),
  },
  /** Journal figure theme: black line art, material shown by line pattern, SI notation. */
  publication: {
    name: 'publication',
    flowUnit: 'L min⁻¹',
    tubeColor: () => '#000000',
    tubeDash: (m) => m?.dash || undefined,
    tubeWidth: (d) => clamp(d * 0.5, 1, 6),
  },
};
