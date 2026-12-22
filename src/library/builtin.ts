import type { ComponentType, Material, Project } from '../model/types';
import { DILUTER_PORTS, EJECTOR_FLOWS, EJECTOR_PORTS, expandEntry, readCatalog, type CatalogEntry } from './catalog';
import { ICONS, ICON_MATCHES, withMatchedIcon } from './icons';

/**
 * The basic parts: the ones with their own symbol or their own rule in the flow solver.
 * Instruments, conditioners, commercial diluters and gas sources are listed in components.js beside the app.
 */
export const CORE_TYPES: ComponentType[] = [
  {
    id: 'inlet', name: 'Inlet', category: 'Flow', behavior: 'inlet', shape: 'inlet', width: 40, height: 40,
    ports: [{ id: 'out', side: 'right', offset: 0.5 }], params: {},
  },
  {
    id: 'splitter', name: 'Splitter', category: 'Flow', behavior: 'junction', shape: 'dot', width: 20, height: 20,
    ports: [
      { id: 'l', side: 'left', offset: 0.5 },
      { id: 'r', side: 'right', offset: 0.5 },
      { id: 't', side: 'top', offset: 0.5 },
      { id: 'b', side: 'bottom', offset: 0.5 },
    ],
    params: {},
  },
  {
    id: 'flowsplit4', name: 'Flow splitter 1:4', category: 'Flow', behavior: 'flowSplitter', shape: 'flowSplitter', width: 60, height: 80,
    ports: [
      { id: 'in', side: 'left', offset: 0.5 },
      { id: 'out1', side: 'right', offset: 0.125 },
      { id: 'out2', side: 'right', offset: 0.375 },
      { id: 'out3', side: 'right', offset: 0.625 },
      { id: 'out4', side: 'right', offset: 0.875 },
    ],
    params: {},
    info: 'Divides the sample between up to four lines. The lines behind the outlets set their flows; the particles split most evenly when all outlets carry the same flow. An outlet without a tube is plugged.',
  },
  {
    id: 'valve', name: 'Valve', category: 'Flow', behavior: 'valve', shape: 'valve', width: 40, height: 20,
    ports: [{ id: 'a', side: 'left', offset: 0.5 }, { id: 'b', side: 'right', offset: 0.5 }],
    params: { open: true },
  },
  {
    id: 'valve3', name: '3-way valve', category: 'Flow', behavior: 'valve3', shape: 'valve3', width: 40, height: 40,
    ports: [
      { id: 'a', side: 'left', offset: 0.5 },
      { id: 'b', side: 'right', offset: 0.5 },
      { id: 'common', side: 'bottom', offset: 0.5 },
    ],
    params: { position: 'a' },
  },
  {
    id: 'filter', name: 'HEPA filter', category: 'Flow', behavior: 'filter', shape: 'filter', width: 60, height: 40,
    ports: [{ id: 'a', side: 'left', offset: 0.5 }, { id: 'b', side: 'right', offset: 0.5 }],
    params: {},
  },
  {
    id: 'mfc', name: 'MFC', category: 'Flow', behavior: 'mfc', shape: 'box', width: 80, height: 40, icon: 'mfc',
    ports: [{ id: 'in', side: 'left', offset: 0.5 }, { id: 'out', side: 'right', offset: 0.5 }],
    params: { flow: 1 },
    info: 'Mass flow controller. A set point in SLPM or SCCM is a standard flow: the app converts it to the volume flow at 20 °C.',
  },
  {
    // Holds its flow like an MFC, as long as the pump behind it keeps the pressure ratio.
    id: 'orifice', name: 'Critical orifice', category: 'Flow', behavior: 'mfc', shape: 'box', width: 120, height: 40,
    ports: [{ id: 'in', side: 'left', offset: 0.5 }, { id: 'out', side: 'right', offset: 0.5 }],
    params: { flow: 1 },
    info: 'A small hole run at sonic speed. It holds a fixed volume flow as long as the pressure behind it stays below about half of the pressure in front.',
  },
  {
    id: 'pump', name: 'Vacuum pump', category: 'Flow', behavior: 'pump', shape: 'pump', width: 40, height: 40,
    ports: [{ id: 'in', side: 'left', offset: 0.5 }, { id: 'out', side: 'right', offset: 0.5 }],
    params: { fixed: false, flow: 1 },
  },
  {
    id: 'flowmeter', name: 'Flow meter', category: 'Flow', behavior: 'dma', shape: 'box', width: 100, height: 40,
    ports: [{ id: 'in', side: 'left', offset: 0.5 }, { id: 'out', side: 'right', offset: 0.5 }],
    params: { volume: 0 },
    info: 'Measures the flow that passes through it. It does not set the flow.',
  },
  {
    id: 'clean', name: 'Clean air', category: 'Flow', behavior: 'cleanSource', shape: 'box', width: 80, height: 40,
    ports: [{ id: 'out', side: 'right', offset: 0.5 }], params: {},
    info: 'Particle-free air, for example filtered compressed air. It holds the gases set here; a gas that is not listed counts as 0.',
  },
  {
    // One gas in nitrogen, or pure nitrogen. The gas is stored like any other, as one "gas:<name> (<unit>)" parameter.
    id: 'gascyl', name: 'Gas cylinder', category: 'Flow', behavior: 'cleanSource', shape: 'box', width: 100, height: 40,
    ports: [{ id: 'out', side: 'right', offset: 0.5 }], params: { cylinder: true },
    info: 'Calibration or test gas from a cylinder: one gas in nitrogen, or pure nitrogen. No particles.',
  },
  {
    // Sets the ozone concentration of the air that passes through; "generator" marks it for the solver.
    id: 'o3gen', name: 'O3 generator', category: 'Flow', behavior: 'dma', shape: 'box', width: 100, height: 40,
    ports: [{ id: 'in', side: 'left', offset: 0.5 }, { id: 'out', side: 'right', offset: 0.5 }],
    params: { generator: true, 'gas:O3 (ppb)': 100 },
    info: 'Ozone generator: a UV lamp or corona discharge in the air that passes through. The air leaves with the ozone concentration set here.',
  },
  {
    // Replaced by the gas cylinder; setups that use it still open.
    id: 'n2', name: 'N2 cylinder', category: 'Flow', behavior: 'cleanSource', shape: 'box', width: 100, height: 40,
    ports: [{ id: 'out', side: 'right', offset: 0.5 }], params: {}, hidden: true,
    info: 'Nitrogen from a cylinder. No particles, and no other gases unless they are set here.',
  },
  {
    // Was called Vent; the id stays so older setups open.
    id: 'vent', name: 'Outlet', category: 'Flow', behavior: 'vent', shape: 'vent', width: 40, height: 20,
    ports: [{ id: 'in', side: 'left', offset: 0.5 }], params: {},
    info: 'Where air leaves the setup: the end of a line that carries more aerosol than the instruments take, or the exhaust of an instrument. It takes whatever arrives. A line from an inlet straight to an outlet carries an excess flow of unknown size, unless a flow is set here.',
  },
  {
    id: 'diluter', name: 'Diluter', category: 'Diluters', behavior: 'diluter', shape: 'diluter', width: 80, height: 60,
    ports: DILUTER_PORTS,
    params: { mode: 'ratio', ratio: 10, dilFlow: 1 },
  },
  {
    id: 'bd', name: 'Bridge diluter (BD)', category: 'Diluters', behavior: 'diluter', shape: 'diluter', width: 80, height: 60,
    // No dilution air: most of the sample passes a HEPA filter inside and rejoins the rest, so flow out equals flow in.
    ports: DILUTER_PORTS, params: { mode: 'ratio', ratio: 10, bridge: true },
  },
  {
    // Fixed ratio, but it only works with clean air on its dilution port.
    id: 'ed', name: 'Ejector diluter (ED)', category: 'Diluters', behavior: 'diluter', shape: 'diluter', width: 80, height: 60,
    ports: EJECTOR_PORTS, params: { mode: 'ratio', ratio: 8, needsAir: true, ...EJECTOR_FLOWS },
    info: 'Clean compressed air, through a critical orifice inside or from an MFC, draws a fixed sample flow in and dilutes it. The instruments take what they need from the outlet; the rest leaves through the excess port beside the outlet. Mirror it to put the two air ports on the other side.',
  },
  {
    // Plain T connector: the flows in the sample and dilution lines set the ratio.
    id: 'tdil', name: 'T diluter', category: 'Diluters', behavior: 'diluter', shape: 'tee', width: 40, height: 40,
    ports: DILUTER_PORTS, params: { mode: 'line' },
  },
  // Generic instruments: not in the list, but older setups use them, and the example does when components.js is missing.
  // Their icons come from the matches in icons.js; the ones named here are the fallback.
  expandEntry({ id: 'cpc', kind: 'cpc', name: 'CPC', flow: 1.0, cutoff: 10, hidden: true, icon: 'cpc-1' }),
  expandEntry({ id: 'smps', kind: 'smps', name: 'SMPS', dma: 'TSI 3081A Long DMA', cpc: 'TSI CPC 3775', sizeMin: 10, sizeMax: 800, hidden: true, icon: 'smps' }),
  expandEntry({ id: 'dma', kind: 'dma', name: 'DMA', sizeMin: 10, sizeMax: 1000, hidden: true, icon: 'dma-1' }),
  expandEntry({ id: 'opc', kind: 'instrument', name: 'OPC', flow: 1.2, hidden: true, icon: 'ops' }),
  expandEntry({ id: 'aps', kind: 'instrument', name: 'APS', flow: 5.0, hidden: true, icon: 'aps' }),
  expandEntry({ id: 'elpi', kind: 'instrument', name: 'ELPI', flow: 10.0, hidden: true, icon: 'elpi' }),
  expandEntry({ id: 'aeth', kind: 'instrument', name: 'Aethalometer', flow: 5.0, hidden: true, icon: 'ae33' }),
  expandEntry({ id: 'generic', kind: 'instrument', name: 'Instrument', flow: 1.0, hidden: true }),
];

const catalog = readCatalog((globalThis as { SETUP_COMPONENTS?: unknown }).SETUP_COMPONENTS, CORE_TYPES.map((t) => t.id));

/** What was wrong with components.js, as messages for the user; empty when all of it could be read. */
export const CATALOG_ERRORS: string[] = [...catalog.errors, ...unknownIcons(catalog.used, ICONS, ICON_MATCHES)];

/**
 * Entries that name an icon icons.js does not have and have no match in icons.js; they show without one.
 * Without icons.js there is nothing to check.
 */
export function unknownIcons(entries: CatalogEntry[], icons: ReadonlyMap<string, unknown>, matches: ReadonlyMap<string, string> = new Map(), source = 'components.js'): string[] {
  if (!icons.size) return [];
  return entries
    .filter((e) => e.icon && !icons.has(e.icon) && !icons.has(matches.get(e.id) ?? ''))
    .map((e) => `${source}: entry "${e.id}" names the icon "${e.icon}", which icons.js does not have; it shows without an icon.`);
}

/** The basic parts and everything components.js lists, each with the icon icons.js matches to it, else the one its entry names. */
export const BUILTIN_TYPES: ComponentType[] = [...CORE_TYPES, ...catalog.types].map((t) => withMatchedIcon(t));

export const DEFAULT_MATERIALS: Material[] = [
  { id: 'ss', name: 'Stainless steel', color: '#7a8798', dash: '' },
  { id: 'csil', name: 'Conductive silicone', color: '#1f2328', dash: '8 3' },
  { id: 'ptfe', name: 'PTFE', color: '#e08a00', dash: '2 3' },
  { id: 'cptfe', name: 'Conductive PTFE', color: '#7c3aed', dash: '8 3 2 3 2 3' },
  { id: 'tygon', name: 'Tygon', color: '#0f9d8a', dash: '4 3' },
  { id: 'copper', name: 'Copper', color: '#b87333', dash: '12 3 2 3' },
];

export const DASH_PRESETS = ['', '8 3', '2 3', '8 3 2 3 2 3', '4 3', '12 3 2 3', '14 4', '1 4'];

/** Common inner diameters in mm offered as presets. */
export const DIAMETER_PRESETS = [2, 3, 4, 4.57, 6, 8, 10, 12];

/** A new setup starts with one inlet, so the canvas is never blank. */
export function emptyProject(): Project {
  const inlet = { id: 'inlet', typeId: 'inlet', x: 0, y: 0, rotation: 0 as const, label: 'Inlet', params: {} };
  return { version: 2, components: [inlet], tubes: [], materials: DEFAULT_MATERIALS, customTypes: [], nextTube: 1 };
}

export function typeMap(project: Project): Map<string, ComponentType> {
  const m = new Map<string, ComponentType>();
  for (const t of BUILTIN_TYPES) m.set(t.id, t);
  for (const t of project.customTypes) m.set(t.id, t);
  return m;
}
