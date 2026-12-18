import type { ComponentType, PortDef, Side } from '../model/types';

/**
 * One line of components.js: a short description of an instrument, conditioner, diluter or gas source.
 * expandEntry turns it into the full component type the app works with.
 */
export interface CatalogEntry {
  id: string;
  kind: 'instrument' | 'cpc' | 'dma' | 'smps' | 'psm' | 'passthrough' | 'conditioner' | 'diluter' | 'source';
  /** Manufacturer and model, or one name for a part without a make. */
  make?: string;
  model?: string;
  name?: string;
  /** Short description shown when the component is selected. */
  info?: string;
  /** Not offered in the component list; kept so older setups that use it still open. */
  hidden?: boolean;
  /** Nominal inlet flow in L/min. */
  flow?: number;
  /** 50 % detection diameter of a CPC in nm. */
  cutoff?: number;
  /** Size range of a DMA, SMPS or PSM in nm. */
  sizeMin?: number;
  sizeMax?: number;
  /** Names of the DMA and CPC inside an SMPS. */
  dma?: string;
  cpc?: string;
  /** Conditioner: cut-off size in µm, temperature in °C, internal volume in mL. */
  cut?: number;
  temp?: number;
  volume?: number;
  /** Conditioner: residence time in s that it adds, whatever the flow; used in place of a volume. */
  time?: number;
  /** Diluter: nominal ratio, and where its dilution air comes from. */
  ratio?: number;
  needsAir?: boolean;
  bridge?: boolean;
  /** Diluter: an MFC in its dilution line sets the air flow, and the ratio follows from the flows. No ratio is needed. */
  line?: boolean;
  /** Passthrough or conditioner: it changes the particles in a way that cannot be estimated, so no number or mass concentration is given behind it. A DMA always does. */
  alters?: boolean;
  /** Instrument: side of the inlet port (left when not given), and an exhaust port on the opposite side. */
  inlet?: Side;
  exhaust?: boolean;
  /** Instrument: supply ports beside the sample flow, for planning: 'vacuum', 'air' (compressed air). */
  aux?: ('vacuum' | 'air')[];
  /** Icon on the box, by its name in icons.js, for example 'cpc'. */
  icon?: string;
}

const KINDS: CatalogEntry['kind'][] = ['instrument', 'cpc', 'dma', 'smps', 'psm', 'passthrough', 'conditioner', 'diluter', 'source'];
const SIDES: Side[] = ['left', 'right', 'top', 'bottom'];
const OPPOSITE: Record<Side, Side> = { left: 'right', right: 'left', top: 'bottom', bottom: 'top' };

/** Box wide enough for the name; a multiple of 20 keeps the ports on the grid. */
export const instrumentWidth = (name: string) => Math.max(100, Math.ceil((name.length * 6.5 + 16) / 20) * 20);

export const DILUTER_PORTS: PortDef[] = [
  { id: 'in', side: 'left', offset: 0.5 },
  { id: 'out', side: 'right', offset: 0.5 },
  { id: 'dil', side: 'top', offset: 0.5 },
];

/**
 * An ejector diluter also has an outlet for the diluted sample that the instruments do not take.
 * Both extra ports are on one side: the dilution air beside the sample inlet, the excess beside the outlet.
 */
export const EJECTOR_PORTS: PortDef[] = [
  { id: 'in', side: 'left', offset: 0.5 },
  { id: 'out', side: 'right', offset: 0.5 },
  { id: 'dil', side: 'top', offset: 0.25 },
  { id: 'excess', side: 'top', offset: 0.75 },
];

/** Nominal flows of an ejector diluter in L/min, and where its dilution air is set: its own critical orifice. */
export const EJECTOR_FLOWS = { sampleFlow: 5, dilFlow: 40, air: 'orifice' };

const AUX_KINDS = ['vacuum', 'air'];
/** Spacing in px of the supply ports along their side. */
const AUX_STEP = 20;

const THROUGH_PORTS: PortDef[] = [
  { id: 'in', side: 'left', offset: 0.5 },
  { id: 'out', side: 'right', offset: 0.5 },
];

/** Size information of a DMA, SMPS or PSM: a range in nm, or one fixed size. */
const sized = (min: number, max: number) => ({ sizeMode: 'range', sizeMin: min, sizeMax: max, size: 100 });

/** Turns one entry into a component type. Throws an Error that says what is wrong with the entry. */
export function expandEntry(e: CatalogEntry): ComponentType {
  const type = baseType(e);
  if (type.shape !== 'box' || type.category !== 'Instruments') return type;
  if (e.aux !== undefined && (!Array.isArray(e.aux) || e.aux.some((a) => !AUX_KINDS.includes(a)))) throw new Error('has an "aux" list with something other than \'vacuum\' and \'air\'');
  const inlet = type.ports[0].side;
  const ports = [...type.ports];
  // Every instrument with a sample flow can send its exhaust somewhere; the port shows with the utility ports.
  if (type.behavior === 'instrument' && !ports.some((p) => p.id === 'exhaust')) ports.push({ id: 'exhaust', side: OPPOSITE[inlet], offset: 0.5, aux: 'exhaust' });
  // Supply ports go on a side the sample does not use, 20 px apart around its middle.
  const aux = [...new Set(e.aux ?? [])];
  const horizontal = inlet === 'left' || inlet === 'right';
  const length = horizontal ? type.width : type.height;
  aux.forEach((kind, i) => {
    const offset = 0.5 + ((i - (aux.length - 1) / 2) * AUX_STEP * (aux.length % 2 ? 1 : 2)) / length;
    ports.push({ id: `aux:${kind}`, side: horizontal ? 'bottom' : 'right', offset, aux: kind });
  });
  return { ...type, ports };
}

function baseType(e: CatalogEntry): ComponentType {
  if (!e || typeof e !== 'object') throw new Error('is not an entry in curly brackets');
  if (typeof e.id !== 'string' || e.id.trim() === '') throw new Error('has no id');
  if (!KINDS.includes(e.kind)) throw new Error(`has the unknown kind "${String(e.kind)}"; use one of ${KINDS.join(', ')}`);
  for (const key of ['name', 'make', 'info', 'icon'] as const) if (e[key] !== undefined && typeof e[key] !== 'string') throw new Error(`needs text for "${key}"`);
  const name = e.name ?? [e.make, e.model].filter(Boolean).join(' ');
  if (!name) throw new Error('has no name: give "name", or "make" and "model"');
  const number = (key: 'flow' | 'cutoff' | 'sizeMin' | 'sizeMax' | 'ratio', min = 0): number => {
    const v = e[key];
    if (typeof v !== 'number' || !Number.isFinite(v) || v < min) throw new Error(`needs a number for "${key}"`);
    return v;
  };
  const optional = (key: 'cut' | 'temp' | 'volume' | 'time') => {
    const v = e[key];
    if (v !== undefined && (typeof v !== 'number' || !Number.isFinite(v) || v < 0)) throw new Error(`needs a number for "${key}"`);
    return v === undefined ? {} : { [key]: v };
  };
  if (e.inlet !== undefined && !SIDES.includes(e.inlet)) throw new Error(`has the unknown inlet side "${String(e.inlet)}"`);

  const common = {
    id: e.id,
    name,
    ...(e.make ? { make: e.make } : {}),
    ...(e.info ? { info: e.info } : {}),
    ...(e.hidden ? { hidden: true } : {}),
    ...(e.icon ? { icon: e.icon } : {}),
    ...(e.kind === 'dma' || ((e.kind === 'passthrough' || e.kind === 'conditioner') && e.alters === true) ? { alters: true } : {}),
  };
  const inlet = e.inlet ?? 'left';
  const instrument = {
    ...common,
    category: 'Instruments' as const,
    behavior: 'instrument' as const,
    shape: 'box' as const,
    width: instrumentWidth(name),
    height: 60,
    ports: [{ id: 'in', side: inlet, offset: 0.5 }, ...(e.exhaust ? [{ id: 'exhaust', side: OPPOSITE[inlet], offset: 0.5 }] : [])],
  };

  switch (e.kind) {
    case 'instrument':
      return { ...instrument, params: { flow: number('flow') } };
    case 'cpc':
      return { ...instrument, kind: 'cpc', height: 80, params: { flow: number('flow'), cutoff: number('cutoff') } };
    case 'smps': {
      // A DMA and a CPC drawn as one box; the instance stores which DMA and CPC it holds.
      if (typeof e.dma !== 'string' || typeof e.cpc !== 'string') throw new Error('needs the names of its "dma" and "cpc"');
      const flow = e.flow === undefined ? 0.3 : number('flow');
      return { ...instrument, kind: 'smps', width: 160, height: 100, params: { flow, dma: e.dma, cpc: e.cpc, ...sized(number('sizeMin'), number('sizeMax')) } };
    }
    case 'dma':
      // Stand-alone DMA: the aerosol flow passes through.
      return { ...instrument, kind: 'dma', behavior: 'dma', ports: THROUGH_PORTS, params: { ...sized(number('sizeMin'), number('sizeMax')), volume: 0 } };
    case 'psm':
      // Takes its inlet flow and hands part of it to the CPC that must follow it.
      return { ...instrument, kind: 'psm', behavior: 'psm', ports: THROUGH_PORTS, params: { flow: number('flow'), ...sized(number('sizeMin'), number('sizeMax')) } };
    case 'passthrough':
      // A device the sample passes through on its way to the instruments.
      return { ...instrument, behavior: 'dma', ports: THROUGH_PORTS, params: { volume: 0, ...optional('volume') } };
    case 'conditioner':
      // The flow passes through unchanged. volume or time adds residence time, cut removes larger particles, temp is information only.
      return {
        ...common,
        category: 'Conditioning',
        behavior: 'dma',
        shape: 'box',
        width: instrumentWidth(name) + 20,
        height: 40,
        ports: THROUGH_PORTS,
        params: { ...(e.time === undefined ? { volume: 0 } : {}), ...optional('cut'), ...optional('temp'), ...optional('volume'), ...optional('time') },
      };
    case 'diluter':
      // line = an MFC in the dilution line sets the air, as for a porous tube diluter: sample in + dilution air = flow out.
      if (e.line) return { ...common, category: 'Diluters', behavior: 'diluter', shape: 'porous', width: 80, height: 60, ports: DILUTER_PORTS, params: { mode: 'line' } };
      // needsAir = an ejector with clean air on the dilution port; bridge = part of the sample is filtered inside; neither = its own dilution air.
      return {
        ...common,
        category: 'Diluters',
        behavior: 'diluter',
        shape: 'diluter',
        width: 80,
        height: 60,
        ports: e.needsAir ? EJECTOR_PORTS : DILUTER_PORTS,
        params: { mode: 'ratio', ratio: number('ratio', 1), ...(e.needsAir ? { needsAir: true, ...EJECTOR_FLOWS } : {}), ...(e.bridge ? { bridge: true } : {}) },
      };
    case 'source':
      // Particle-free gas; it holds only the gases set on it.
      return {
        ...common,
        category: 'Flow',
        behavior: 'cleanSource',
        shape: 'box',
        width: instrumentWidth(name),
        height: 40,
        ports: [{ id: 'out', side: 'right', offset: 0.5 }],
        params: {},
      };
  }
}

/**
 * Reads the list that components.js sets, or another list of such entries: `source` names it in the messages.
 * An entry that cannot be used is left out and reported; `taken` holds the ids of the basic parts, which an entry may not reuse.
 * `used` holds the entries that became `types`, in the same order.
 */
export function readCatalog(raw: unknown, taken: Iterable<string> = [], source = 'components.js'): { types: ComponentType[]; used: CatalogEntry[]; errors: string[] } {
  if (raw === undefined) return { types: [], used: [], errors: [`${source} was not found beside the app: only the basic parts are available.`] };
  if (!Array.isArray(raw)) return { types: [], used: [], errors: [`${source} does not hold a list of components: only the basic parts are available.`] };
  const ids = new Set(taken);
  const types: ComponentType[] = [];
  const used: CatalogEntry[] = [];
  const errors: string[] = [];
  raw.forEach((entry: CatalogEntry, i) => {
    const label = entry && typeof entry === 'object' && typeof entry.id === 'string' && entry.id ? `"${entry.id}"` : `number ${i + 1}`;
    try {
      const type = expandEntry(entry);
      if (ids.has(type.id)) throw new Error('uses an id that another component already has');
      ids.add(type.id);
      types.push(type);
      used.push(entry);
    } catch (err) {
      errors.push(`${source}: entry ${label} ${(err as Error).message}.`);
    }
  });
  return { types, used, errors };
}

const FIELD_ORDER: (keyof CatalogEntry)[] = [
  'id', 'kind', 'make', 'model', 'name', 'flow', 'cutoff', 'dma', 'cpc', 'sizeMin', 'sizeMax',
  'cut', 'temp', 'volume', 'time', 'ratio', 'needsAir', 'bridge', 'line', 'alters', 'inlet', 'exhaust', 'aux', 'icon', 'hidden', 'info',
];

/** The entry as one line of components.js. */
export function entryLine(e: CatalogEntry): string {
  const text = (v: unknown): string => (Array.isArray(v) ? `[${v.map(text).join(', ')}]` : typeof v === 'string' ? `'${v.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'` : String(v));
  const fields = FIELD_ORDER.filter((k) => e[k] !== undefined && e[k] !== false && e[k] !== '' && !(Array.isArray(e[k]) && !(e[k] as unknown[]).length)).map((k) => `${k}: ${text(e[k])}`);
  return `  { ${fields.join(', ')} },`;
}
