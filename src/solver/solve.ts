import { isLoose, type ComponentInstance, type ComponentType, type PortRef, type Project, type Side, type Tube } from '../model/types';
import { typeMap } from '../library/builtin';
import { BOX_INLET_TYPE, BOX_OUTLET_TYPE, BOX_THROUGH_TYPE, BOX_TYPE, boxType, noteLabel } from '../model/notes';
import { solveLinear, type LinEq } from './linear';
import { DEFAULT_LOSS_SIZES, bendPenetration, contractionPenetration, reynolds, tubePenetration, tubePressureDrop } from './losses';

export interface Warning {
  message: string;
  componentId?: string;
  tubeId?: string;
}

export interface Solution {
  /** Flow per tube in L/min, positive in the drawn from → to direction; null = undetermined. */
  flows: Record<string, number | null>;
  /**
   * Tubes that carry an excess flow of unknown size to an outlet: 1 when it runs in the drawn from → to direction, -1 against it.
   * Their flow is null, and so is everything that depends on its size.
   */
  excess: Record<string, 1 | -1>;
  /** Flow entering each component port, keyed "componentId:portId". */
  portFlow: Record<string, number | null>;
  /** Fraction of original sample air per tube (1 = undiluted, 0 = clean); null = unknown or no flow. */
  conc: Record<string, number | null>;
  /** Sample fraction reaching each instrument. */
  instrumentConc: Record<string, number | null>;
  /** Expected particle number concentration per tube in #/cm³, from the values set on the inlets; null = unknown. */
  number: Record<string, number | null>;
  /** Expected particle mass concentration per tube in µg/m³; null = unknown. */
  mass: Record<string, number | null>;
  instrumentNumber: Record<string, number | null>;
  instrumentMass: Record<string, number | null>;
  /** Names of the gases set on the inlets and clean gas sources; the gas lists follow this order. */
  gases: string[];
  /** Expected gas concentration per tube, in the unit the user gave at the inlet. */
  gas: Record<string, (number | null)[]>;
  instrumentGas: Record<string, (number | null)[]>;
  /** Reynolds number per tube; null when there is no solved flow. */
  reynolds: Record<string, number | null>;
  /** Pressure drop in Pa over each tube; null when the length or the flow is not known. */
  pressureDrop: Record<string, number | null>;
  /** Pressure in Pa relative to ambient at the end of each tube, from the tubing on the way; null = unknown. */
  pressure: Record<string, number | null>;
  /** Pressure in Pa relative to ambient at the inlet of each instrument. */
  instrumentPressure: Record<string, number | null>;
  /** Mean time in s that the sample air has spent in the setup when it leaves each tube; null when a length on the way is not set. */
  time: Record<string, number | null>;
  instrumentTime: Record<string, number | null>;
  /** Particle sizes in nm of the loss calculation; the penetration lists follow this order. */
  sizes: number[];
  /** Fraction of particles that pass each tube, per size: its length, its bends, and the tee branch or contraction where it starts. */
  tubePen: Record<string, (number | null)[]>;
  /** Fraction of particles left at the end of each tube, counted from where the sample entered the setup. */
  pen: Record<string, (number | null)[]>;
  instrumentPen: Record<string, (number | null)[]>;
  warnings: Warning[];
}

const FLOW_EPS = 1e-9;
/** Source name of the default equations, which may be overruled. */
const SOFT = 'default';
const AMBIENT_PRESSURE = 101325; // Pa
/** Drop in Pa at an instrument inlet above which the lower air density changes its reading noticeably. */
const INSTRUMENT_PRESSURE_WARNING = 5000;
/** Drop in Pa over one tube above which the air can no longer be taken as incompressible. */
const TUBE_PRESSURE_WARNING = 10000;
/** Parameters named "gas:<name>" on an inlet or a clean gas source hold gas concentrations. */
export const GAS_PREFIX = 'gas:';
const num = (v: unknown, fallback = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);

/** Units an MFC set point can be given in: volume flows, and the standard flows SLPM and SCCM. */
export const MFC_UNITS = ['L/min', 'mL/min', 'SLPM', 'SCCM'];
/** Reference temperatures in °C that makers of MFCs use for a standard flow. */
export const STANDARD_TEMPERATURES = [0, 20, 21.1, 25];
const CALC_TEMPERATURE = 293.15; // K; the app calculates at 20 °C and 101.3 kPa

/**
 * Set point of an MFC as a volume flow in L/min at 20 °C. SLPM and SCCM are standard flows:
 * the amount of gas as a volume at 101.3 kPa and the reference temperature (0 °C unless set).
 * Unlike other values, the set point is stored in the unit it was given in, as it is read on the controller.
 */
export function mfcFlow(params: Record<string, unknown>): number {
  const v = num(params.flow);
  if (params.unit === 'mL/min') return v / 1000;
  if (params.unit !== 'SLPM' && params.unit !== 'SCCM') return v;
  return ((params.unit === 'SCCM' ? v / 1000 : v) * CALC_TEMPERATURE) / (273.15 + num(params.stdTemp, 0));
}

/**
 * Settings of an ejector diluter. Its dilution air, through its own critical orifice or from an MFC in the line,
 * draws in a fixed sample flow. With the orifice the ratio is the calibrated one that is set; with an MFC it follows from the flows.
 */
export function ejector(comp: ComponentInstance, type: ComponentType): { sampleFlow: number; air: 'orifice' | 'line'; dilFlow: number; ratio: number } {
  const v = (key: string) => comp.params[key] ?? type.params[key];
  return { sampleFlow: num(v('sampleFlow'), 5), air: v('air') === 'line' ? 'line' : 'orifice', dilFlow: num(v('dilFlow'), 40), ratio: Math.max(1, num(v('ratio'), 1)) };
}

type Terms = [number, number][];

/** Type id of the stand-in component for a vacuum or compressed air port of an instrument. */
const AUX_TYPE_ID = '__aux';
const AUX_TYPE: ComponentType = {
  id: AUX_TYPE_ID, name: 'Utility port', category: 'Flow', behavior: 'boundary', shape: 'box', width: 0, height: 0,
  ports: [{ id: 'p', side: 'left', offset: 0.5 }], params: {}, hidden: true,
};

/** A setup whose tubes all end on a port: what the solver works on. */
type Joined = Omit<Project, 'tubes'> & { tubes: Tube<PortRef>[] };

/** Type id of the stand-in component for a loose tube end. */
const LOOSE_TYPE_ID = '__loose';
/** A loose tube end is open to the room: it takes or gives what the line requires, or nothing. */
const LOOSE_TYPE: ComponentType = {
  id: LOOSE_TYPE_ID, name: 'Loose end', category: 'Flow', behavior: 'boundary', shape: 'box', width: 0, height: 0,
  ports: [{ id: 'p', side: 'left', offset: 0.5 }], params: {}, hidden: true,
};

/**
 * The setup as the solver sees it. A text box with tubes becomes a component that is an open end, and so does a loose tube end.
 * A vacuum or compressed air port of an instrument becomes an open end of its own,
 * so a supply line never changes the sample flow of the instrument.
 */
function withOpenEnds(project: Project, types: Map<string, ComponentType>): { project: Joined; types: Map<string, ComponentType> } {
  const compById = new Map(project.components.map((c) => [c.id, c]));
  const extra = new Map<string, ComponentInstance>();
  const stand = (id: string, typeId: string, label: string, params: ComponentInstance['params']) =>
    extra.set(id, { id, typeId, x: 0, y: 0, rotation: 0, label, params });
  const boxes = new Map((project.notes ?? []).filter((n) => n.box).map((n) => [n.id, n]));
  const end = (t: Tube, side: 'from' | 'to'): PortRef => {
    const ref = t[side];
    if (isLoose(ref)) {
      const id = `${t.id}|${side}`;
      stand(id, LOOSE_TYPE_ID, `Loose end of ${t.name}`, {});
      return { component: id, port: 'p' };
    }
    const box = boxes.get(ref.component);
    if (box) {
      const role = box.box?.role;
      if (!extra.has(box.id)) stand(box.id, boxType(role).id, noteLabel(box), role ? { ...box.box?.params } : {});
      return ref;
    }
    const c = compById.get(ref.component);
    const port = c && types.get(c.typeId)?.ports.find((p) => p.id === ref.port);
    if (!c || !port || (port.aux !== 'vacuum' && port.aux !== 'air')) return ref;
    const id = `${c.id}|${port.id}`;
    const flow = c.params[port.id];
    if (!extra.has(id)) stand(id, AUX_TYPE_ID, `${c.label} ${port.aux}`, { out: port.aux === 'vacuum', ...(typeof flow === 'number' ? { flow } : {}) });
    return { component: id, port: 'p' };
  };
  const tubes = project.tubes.map((t): Tube<PortRef> => {
    const from = end(t, 'from');
    const to = end(t, 'to');
    return from === t.from && to === t.to ? (t as Tube<PortRef>) : { ...t, from, to };
  });
  if (!extra.size) return { project: { ...project, tubes }, types };
  return {
    project: { ...project, tubes, components: [...project.components, ...extra.values()] },
    types: new Map([...types, ...[BOX_TYPE, BOX_INLET_TYPE, BOX_OUTLET_TYPE, BOX_THROUGH_TYPE, AUX_TYPE, LOOSE_TYPE].map((t) => [t.id, t] as [string, ComponentType])]),
  };
}

/** Two flows in L/min assumed in turn for an outlet whose flow nothing fixes. A result that differs between them depends on the unknown excess flow. */
const EXCESS_FLOWS = [1e4, 2e4];

const same = (a: number | null, b: number | null) => (a === null || b === null ? a === b : Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b)));
const agree = (a: Record<string, number | null>, b: Record<string, number | null>) =>
  Object.fromEntries(Object.keys(a).map((k) => [k, same(a[k], b[k]) ? a[k] : null]));
const agreeLists = (a: Record<string, (number | null)[]>, b: Record<string, (number | null)[]>) =>
  Object.fromEntries(Object.keys(a).map((k) => [k, a[k].map((v, i) => (same(v, b[k][i]) ? v : null))]));

export function solve(project: Project, types: Map<string, ComponentType> = typeMap(project)): Solution {
  const sol = solveOpen(project, types);
  const loose: Warning[] = project.tubes
    .filter((t) => isLoose(t.from) || isLoose(t.to))
    .map((t) => ({ message: `${t.name} has a loose end: it is open to the room`, tubeId: t.id }));
  return loose.length ? { ...sol, warnings: [...loose, ...sol.warnings] } : sol;
}

function solveOpen(project: Project, types: Map<string, ComponentType>): Solution {
  const open = withOpenEnds(project, types);
  const a = solveWith(open.project, open.types, EXCESS_FLOWS[0]);
  if (!a.usesExcess) return a.sol;
  // Solved again with another excess flow: what stays the same does not depend on it.
  const b = solveWith(open.project, open.types, EXCESS_FLOWS[1]).sol;
  const s = a.sol;
  const flows = agree(s.flows, b.flows);
  const excess: Solution['excess'] = {};
  const warnings = s.warnings.filter((w) => b.warnings.some((v) => v.message === w.message));
  for (const t of project.tubes) {
    const qa = s.flows[t.id];
    const qb = b.flows[t.id];
    if (flows[t.id] !== null || qa === null || qb === null) continue;
    if (qa > 0 === qb > 0) excess[t.id] = qa > 0 ? 1 : -1;
    else warnings.push({ message: `Flow in ${t.name} is undetermined: nothing fixes it`, tubeId: t.id });
  }
  return {
    ...s, flows, excess, warnings,
    portFlow: agree(s.portFlow, b.portFlow), conc: agree(s.conc, b.conc), instrumentConc: agree(s.instrumentConc, b.instrumentConc),
    number: agree(s.number, b.number), mass: agree(s.mass, b.mass), instrumentNumber: agree(s.instrumentNumber, b.instrumentNumber), instrumentMass: agree(s.instrumentMass, b.instrumentMass),
    gas: agreeLists(s.gas, b.gas), instrumentGas: agreeLists(s.instrumentGas, b.instrumentGas),
    reynolds: agree(s.reynolds, b.reynolds), pressureDrop: agree(s.pressureDrop, b.pressureDrop), pressure: agree(s.pressure, b.pressure), instrumentPressure: agree(s.instrumentPressure, b.instrumentPressure),
    time: agree(s.time, b.time), instrumentTime: agree(s.instrumentTime, b.instrumentTime),
    tubePen: agreeLists(s.tubePen, b.tubePen), pen: agreeLists(s.pen, b.pen), instrumentPen: agreeLists(s.instrumentPen, b.instrumentPen),
  };
}

function solveWith(project: Joined, types: Map<string, ComponentType>, excessFlow: number): { sol: Solution; usesExcess: boolean } {
  const warnings: Warning[] = [];
  const tubes = project.tubes;
  const compById = new Map(project.components.map((c) => [c.id, c]));

  // Inflow at a port, as terms over the tube flows.
  const portTerms = new Map<string, Terms>();
  tubes.forEach((t, i) => {
    const push = (key: string, sign: number) => {
      const list = portTerms.get(key) ?? [];
      list.push([i, sign]);
      portTerms.set(key, list);
    };
    push(`${t.from.component}:${t.from.port}`, -1);
    push(`${t.to.component}:${t.to.port}`, 1);
  });

  const eqs: LinEq[] = [];
  /** Defaults that apply only where the rest of the setup leaves a flow open. */
  const soft: LinEq[] = [];
  /** Later defaults, in the order they apply: supply ports, outlets, text boxes. */
  const softAux: LinEq[] = [];
  const softOutlet: LinEq[] = [];
  const softBox: LinEq[] = [];
  for (const c of project.components) {
    const type = types.get(c.typeId);
    if (!type) continue;
    const f = (port: string): Terms => portTerms.get(`${c.id}:${port}`) ?? [];
    const conn = (port: string) => f(port).length > 0;
    const add = (terms: Terms, rhs: number) => {
      if (terms.length > 0) eqs.push({ terms, rhs, source: c.id });
    };
    const p = c.params;

    switch (type.behavior) {
      case 'inlet':
      case 'cleanSource':
        break; // free boundary
      case 'vent':
        // An outlet takes what arrives. Where nothing else fixes that, the line carries an excess flow of unknown size.
        // A text box that is an outlet can take several lines.
        if (typeof p.flow === 'number') add(type.ports.flatMap((port) => f(port.id)), p.flow);
        else for (const port of type.ports) if (conn(port.id)) softOutlet.push({ terms: f(port.id), rhs: excessFlow, source: SOFT });
        break;
      case 'boundary':
        if (type.id === AUX_TYPE_ID) {
          // A supply port carries its set flow; one without a set flow carries what its line requires, or nothing.
          if (typeof p.flow === 'number') add(f('p'), p.out === true ? -p.flow : p.flow);
          else softAux.push({ terms: f('p'), rhs: 0, source: SOFT });
        } else {
          for (const port of type.ports) if (conn(port.id)) softBox.push({ terms: f(port.id), rhs: 0, source: SOFT });
        }
        break;
      case 'instrument': {
        const q = num(p.flow);
        if (conn('in')) add(f('in'), q);
        else warnings.push({ message: `${c.label} is not connected`, componentId: c.id });
        if (conn('exhaust')) add(f('exhaust'), -q);
        break;
      }
      case 'pump': {
        const q = num(p.flow);
        if (p.fixed === true) {
          if (conn('in')) add(f('in'), q);
          else if (conn('out')) add(f('out'), -q);
        }
        if (conn('in') && conn('out')) add([...f('in'), ...f('out')], 0);
        break;
      }
      case 'mfc': {
        const q = mfcFlow(p);
        if (conn('in')) add(f('in'), q);
        if (conn('out')) add(f('out'), -q);
        break;
      }
      case 'junction':
        add(type.ports.flatMap((port) => f(port.id)), 0);
        break;
      case 'flowSplitter': {
        // What enters leaves through the connected outlets; an outlet without a tube is plugged.
        // An unconnected inlet is open to ambient air.
        const outs = type.ports.filter((port) => port.id !== 'in' && conn(port.id)).map((port) => f(port.id));
        if (conn('in')) add([...f('in'), ...outs.flat()], 0);
        // The lines behind the outlets set their flows. An outlet that nothing else fixes takes the same flow as the first one.
        for (const o of outs.slice(1)) soft.push({ terms: [...outs[0], ...o.map(([i, k]) => [i, -k] as [number, number])], rhs: 0, source: SOFT });
        break;
      }
      case 'dma':
        if (conn('in') && conn('out')) add([...f('in'), ...f('out')], 0);
        break;
      case 'psm': {
        if (conn('in')) add(f('in'), num(p.flow));
        else warnings.push({ message: `${c.label} is not connected`, componentId: c.id });
        // The outlet flow is whatever the CPC behind it draws; the rest leaves through the PSM's own exhaust.
        const t = tubes.find((tb) => (tb.from.component === c.id && tb.from.port === 'out') || (tb.to.component === c.id && tb.to.port === 'out'));
        const other = t && compById.get(t.from.component === c.id ? t.to.component : t.from.component);
        if (!other || types.get(other.typeId)?.kind !== 'cpc')
          warnings.push({ message: `${c.label} needs a CPC on its outlet`, componentId: c.id });
        break;
      }
      case 'valve':
      case 'filter': {
        // An unconnected side is open to ambient air.
        if (type.behavior === 'valve' && p.open === false) {
          add(f('a'), 0);
          add(f('b'), 0);
        } else if (conn('a') && conn('b')) {
          add([...f('a'), ...f('b')], 0);
        }
        break;
      }
      case 'valve3': {
        const selected = p.position === 'b' ? 'b' : 'a';
        const other = selected === 'a' ? 'b' : 'a';
        add(f(other), 0);
        if (conn('common') && conn(selected)) add([...f('common'), ...f(selected)], 0);
        break;
      }
      case 'diluter': {
        if (type.params.bridge === true) {
          // A bridge diluter filters part of the sample inside: it changes the concentration, not the flow.
          if (conn('in') && conn('out')) add([...f('in'), ...f('out')], 0);
          break;
        }
        const s = f('in');
        const o = f('out');
        const d = f('dil');
        if (p.needsAir === true && !conn('dil'))
          warnings.push({ message: `${c.label} needs clean air on its dilution port`, componentId: c.id });
        if (p.needsAir === true) {
          // An ejector draws a fixed sample flow. Its outlet is an open source: the instruments take what they need.
          const e = ejector(c, type);
          add(s, e.sampleFlow);
          if (e.air === 'orifice') add(d, e.dilFlow);
          // What the instruments do not take leaves through the excess port; without a tube there it leaves unseen.
          const x = f('excess');
          if (x.length > 0 && (conn('dil') || e.air === 'orifice'))
            add([...s, ...d, ...o, ...x], -((conn('in') ? 0 : e.sampleFlow) + (conn('dil') ? 0 : e.dilFlow)));
          break;
        }
        const out = o;
        const ratio = Math.max(1, num(p.ratio, 1));
        const dilFlow = num(p.dilFlow);
        const ratioEq: Terms = [...out, ...s.map(([i, k]) => [i, k * ratio] as [number, number])];
        if (conn('dil')) {
          add([...s, ...d, ...out], 0);
          if (p.mode === 'ratio') add(ratioEq, 0);
          else if (p.mode === 'flow') add(d, dilFlow);
        } else if (p.mode === 'ratio') {
          add(ratioEq, 0);
        } else if (p.mode === 'flow') {
          add([...s, ...out], -dilFlow);
        } else {
          add([...s, ...out], 0);
          warnings.push({ message: `${c.label} takes dilution air from a line, but its dilution port is not connected`, componentId: c.id });
        }
        break;
      }
    }
  }

  // The defaults come last, so one that contradicts a real setting is dropped without a conflict.
  const lin = solveLinear(tubes.length, [...eqs, ...soft, ...softAux, ...softOutlet, ...softBox]);

  for (const id of new Set(lin.conflicts)) {
    if (id === SOFT) continue;
    const c = compById.get(id);
    warnings.push({ message: `Flow conflict at ${c?.label ?? id}: its setting cannot be met together with the rest of the setup`, componentId: id });
  }

  const flows: Record<string, number | null> = {};
  tubes.forEach((t, i) => {
    const v = lin.values[i];
    flows[t.id] = v === null ? null : Math.abs(v) < FLOW_EPS ? 0 : v;
    if (v === null) warnings.push({ message: `Flow in ${t.name} is undetermined: nothing fixes it`, tubeId: t.id });
  });

  const portFlow: Record<string, number | null> = {};
  for (const [key, terms] of portTerms) {
    let sum: number | null = 0;
    for (const [i, sign] of terms) {
      const v = flows[tubes[i].id];
      if (v === null || sum === null) sum = null;
      else sum += sign * v;
    }
    portFlow[key] = sum;
  }

  for (const c of project.components) {
    const type = types.get(c.typeId);
    if (!type) continue;
    // Net flow into the component over all its ports.
    const net = type.ports.reduce((sum, port) => sum + (portFlow[`${c.id}:${port.id}`] ?? 0), 0);
    if (type.behavior === 'inlet' && net > FLOW_EPS)
      warnings.push({ message: `Air leaves the setup through ${c.label}`, componentId: c.id });
    if (type.behavior === 'vent' && net < -FLOW_EPS)
      warnings.push({ message: `Air enters the setup through ${c.label}`, componentId: c.id });
    if (type.behavior === 'diluter' && c.params.needsAir === true) {
      const e = ejector(c, type);
      const air = e.air === 'orifice' ? e.dilFlow : portFlow[`${c.id}:dil`];
      const taken = -(portFlow[`${c.id}:out`] ?? 0);
      if (typeof air === 'number' && taken > e.sampleFlow + air + 1e-6)
        warnings.push({ message: `${c.label} delivers ${formatNumber(e.sampleFlow + air)} L/min, but ${formatNumber(taken)} L/min is taken from it`, componentId: c.id });
    }
    if (type.behavior === 'instrument' && (portFlow[`${c.id}:in`] ?? 0) < -FLOW_EPS)
      warnings.push({ message: `${c.label} has a negative sample flow`, componentId: c.id });
  }

  // A bridge diluter filters part of the sample inside, so everything carried by the sample drops by its ratio.
  const keep = (c: ComponentInstance, type: ComponentType) => (type.params.bridge === true ? 1 / Math.max(1, num(c.params.ratio, 1)) : 1);
  const through = (c: ComponentInstance, type: ComponentType, v: number) => v * keep(c, type);
  const fraction = (_: ComponentInstance, type: ComponentType) => ambientFraction(type);
  const { conc, loop } = propagate(project, types, flows, { source: fraction, cap: 1, through });
  // Concentrations mix like the sample fraction, but start from the value set on each inlet.
  const inletValue = (param: string) => (c: ComponentInstance, type: ComponentType) =>
    type.behavior === 'inlet' ? (typeof c.params[param] === 'number' ? (c.params[param] as number) : null) : ambientFraction(type) === 0 ? 0 : null;
  // A DMA lets one size pass and an oxidation flow reactor forms new particle mass: what leaves them cannot be estimated.
  const particles = (c: ComponentInstance, type: ComponentType, v: number) => (type.alters ? null : through(c, type, v));
  const number = propagate(project, types, flows, { source: inletValue('number'), through: particles }).conc;
  const mass = propagate(project, types, flows, { source: inletValue('mass'), through: particles }).conc;

  // Gases are diluted by clean air only: filters and bridge diluters let them pass.
  const gasKeys = [
    ...new Set(
      project.components.flatMap((c) =>
        ['inlet', 'cleanSource'].includes(types.get(c.typeId)?.behavior ?? '') || types.get(c.typeId)?.params.generator === true ? Object.keys(c.params).filter((k) => k.startsWith(GAS_PREFIX) && typeof c.params[k] === 'number') : [],
      ),
    ),
  ];
  const gas: Record<string, (number | null)[]> = {};
  for (const t of tubes) gas[t.id] = [];
  gasKeys.forEach((key, i) => {
    const r = propagate(project, types, flows, {
      source: (c, type) =>
        // A clean gas source holds the gases set on it and none of the others.
        typeof c.params[key] === 'number' && (type.behavior === 'inlet' || type.behavior === 'cleanSource' || type.params.generator === true)
          ? (c.params[key] as number)
          : type.behavior === 'cleanSource' || type.behavior === 'diluter' ? 0 : null,
      // An ozone generator sets the concentration of the air that leaves it, whatever entered.
      fixed: (c, type) => (type.params.generator === true && typeof c.params[key] === 'number' ? (c.params[key] as number) : null),
      passFilter: true,
    }).conc;
    for (const t of tubes) gas[t.id][i] = r[t.id];
  });

  // A splitter that joins lines and divides them again does not mix the air before it splits:
  // the lines behind it get unequal shares of each. A pass-through text box can be a chamber that mixes, so it is left out.
  for (const n of buildNodes(project, types, flows)) {
    if ((n.type.behavior !== 'junction' && n.type.behavior !== 'flowSplitter') || n.type.id === BOX_THROUGH_TYPE.id) continue;
    const qIn = n.ins.reduce((s, t) => s + t.q, 0);
    const qOut = n.outs.reduce((s, t) => s + t.q, 0);
    const ambient = qOut - qIn > FLOW_EPS;
    const streams = n.ins.length + (ambient ? 1 : 0);
    if (streams < 2 || n.outs.length < 2) continue;
    // Branches of one sample that join again carry the same air: there is nothing to mix.
    const first = n.ins[0];
    const alike =
      !ambient &&
      conc[first.id] !== null &&
      n.ins.every((t) => same(conc[t.id], conc[first.id]) && gas[t.id].every((v, i) => same(v, gas[first.id][i])));
    if (alike) continue;
    warnings.push({
      message: `${n.comp.label} joins ${streams} lines and divides into ${n.outs.length}: the air is not mixed where it splits, so the lines behind it get unequal dilution. The values shown assume perfect mixing. Join the lines first, mix them (static mixer or a mixing length), then split.`,
      componentId: n.comp.id,
    });
  }

  const reynoldsOf: Record<string, number | null> = {};
  const ownTime: Record<string, number | null> = {};
  const pressureDrop: Record<string, number | null> = {};
  for (const t of tubes) {
    const q = flows[t.id];
    reynoldsOf[t.id] = q === null ? null : reynolds(q, t.diameter);
    ownTime[t.id] = q === null ? null : residenceTime(q, t.diameter, t.length);
    pressureDrop[t.id] = q === null ? null : tubePressureDrop(q, t.diameter, t.length);
    if ((pressureDrop[t.id] ?? 0) > TUBE_PRESSURE_WARNING)
      warnings.push({
        message: `${t.name} loses ${formatPressure(pressureDrop[t.id])}: the flows and losses are calculated for air near ambient pressure`,
        tubeId: t.id,
      });
  }
  const pressure = pressureAlong(buildNodes(project, types, flows), tubes, flows, pressureDrop);

  // Age of the sample air. The product of sample fraction and age mixes like a concentration,
  // so clean dilution air does not make the sample look younger.
  const ageProduct = propagate(project, types, flows, {
    source: () => 0,
    // A tube with clean air carries no sample, so its length is not needed.
    alongTube: (id, v) => (conc[id] === 0 ? v : ownTime[id] === null || conc[id] === null ? null : v + (conc[id] as number) * (ownTime[id] as number)),
    through: (c, type, v, q, out) => v * keep(c, type) + (conc[out] ?? 0) * ((num(c.params.volume ?? type.params.volume) / 1000 / q) * 60 + num(c.params.time ?? type.params.time)),
  }).conc;
  const time: Record<string, number | null> = {};
  for (const t of tubes) {
    const c = conc[t.id];
    const a = ageProduct[t.id];
    time[t.id] = c === null || c <= 0 || a === null || ownTime[t.id] === null ? null : a / c + (ownTime[t.id] as number);
  }

  // Particle losses per size: what is left of the sample's particles mixes like a concentration too.
  const sizes = project.lossSizes?.length ? project.lossSizes : DEFAULT_LOSS_SIZES;
  const tubePen: Record<string, (number | null)[]> = {};
  const pen: Record<string, (number | null)[]> = {};
  const entries = tubeEntries(project, types, flows);
  for (const t of tubes) {
    const q = flows[t.id];
    const entry = entries.get(t.id);
    tubePen[t.id] = sizes.map((d) => {
      const straight = q === null ? null : tubePenetration(q, t.diameter, t.length, d);
      if (straight === null || q === null) return null;
      const bends = Math.max(0, num(t.bends)) + (entry?.branch ? 1 : 0);
      return straight * bendPenetration(q, t.diameter, bends, d) * (entry ? contractionPenetration(q, entry.from, t.diameter, d) : 1);
    });
    pen[t.id] = [];
  }
  sizes.forEach((d, i) => {
    const left = propagate(project, types, flows, {
      source: fraction,
      cap: 1,
      alongTube: (id, v) => (conc[id] === 0 ? v : tubePen[id][i] === null ? null : v * (tubePen[id][i] as number)),
      // A cyclone or impactor is taken as a sharp cut at its cut-off size.
      through: (c, type, v) => {
        const cut = c.params.cut ?? type.params.cut;
        return typeof cut === 'number' && d >= cut * 1000 ? 0 : v * keep(c, type);
      },
    }).conc;
    for (const t of tubes) {
      const c = conc[t.id];
      const own = tubePen[t.id][i];
      pen[t.id][i] = c === null || c <= 0 || left[t.id] === null || own === null ? null : ((left[t.id] as number) * own) / c;
    }
  });
  if (loop) warnings.push({ message: 'The setup has a recirculation loop; dilution ratios inside it are not calculated' });

  const instrumentConc: Record<string, number | null> = {};
  const instrumentNumber: Record<string, number | null> = {};
  const instrumentMass: Record<string, number | null> = {};
  const instrumentTime: Record<string, number | null> = {};
  const instrumentPen: Record<string, (number | null)[]> = {};
  const instrumentPressure: Record<string, number | null> = {};
  const instrumentGas: Record<string, (number | null)[]> = {};
  for (const c of project.components) {
    if (types.get(c.typeId)?.behavior !== 'instrument') continue;
    const t = tubes.find(
      (tb) => (tb.to.component === c.id && tb.to.port === 'in') || (tb.from.component === c.id && tb.from.port === 'in'),
    );
    instrumentConc[c.id] = t ? conc[t.id] : null;
    instrumentNumber[c.id] = t ? number[t.id] : null;
    instrumentMass[c.id] = t ? mass[t.id] : null;
    instrumentTime[c.id] = t ? time[t.id] : null;
    instrumentPen[c.id] = t ? pen[t.id] : sizes.map(() => null);
    instrumentGas[c.id] = t ? gas[t.id] : gasKeys.map(() => null);
    instrumentPressure[c.id] = t ? pressure[t.id] : null;
    const drop = -(instrumentPressure[c.id] ?? 0);
    if (drop > INSTRUMENT_PRESSURE_WARNING)
      warnings.push({
        message: `${c.label} samples at ${formatPressure(drop)} below ambient: it reads concentrations about ${Math.round((drop / AMBIENT_PRESSURE) * 100)} % low`,
        componentId: c.id,
      });
  }

  const sol: Solution = {
    flows, excess: {}, portFlow, conc, instrumentConc, number, mass, instrumentNumber, instrumentMass,
    gases: gasKeys.map((k) => k.slice(GAS_PREFIX.length)), gas, instrumentGas,
    reynolds: reynoldsOf, pressureDrop, pressure, instrumentPressure, time, instrumentTime, sizes, tubePen, pen, instrumentPen, warnings,
  };
  return { sol, usesExcess: softOutlet.length > 0 };
}

/** Sample fraction of air that enters a component from outside the drawn setup. */
function ambientFraction(type: ComponentType): number {
  switch (type.behavior) {
    case 'cleanSource':
    case 'filter':
    case 'diluter':
      return 0;
    default:
      return 1;
  }
}

/**
 * Propagates a mixing quantity (the fraction of original sample air, or a concentration) along the flow direction.
 * At every component the outgoing value is the flow-weighted mean of what enters,
 * including air drawn from outside. The value stored per tube is the one at the start of the tube.
 */
interface MixRule {
  /** Value of outside air that enters at a component, or null when that is not known. */
  source(comp: ComponentInstance, type: ComponentType): number | null;
  /** true for gases: a particle filter does not remove them. */
  passFilter?: boolean;
  /** Value a component gives to the air that leaves it, whatever entered; null = it mixes as usual. */
  fixed?(comp: ComponentInstance, type: ComponentType): number | null;
  /** Upper limit of the mixed value. */
  cap?: number;
  /** Value at the end of a tube from the value at its start; null = unknown. */
  alongTube?(tubeId: string, v: number): number | null;
  /** Value leaving a component from the mixed value that entered it; null = unknown. q is the flow through it in L/min, out one of its outgoing tubes. */
  through?(comp: ComponentInstance, type: ComponentType, v: number, q: number, out: string): number | null;
}

function propagate(
  project: Joined,
  types: Map<string, ComponentType>,
  flows: Record<string, number | null>,
  rule: MixRule,
): { conc: Record<string, number | null>; loop: boolean } {
  const conc: Record<string, number | null> = {};
  const known = new Set<string>();
  for (const t of project.tubes) {
    const q = flows[t.id];
    if (q === null || q === 0) {
      conc[t.id] = null;
      if (q === 0) known.add(t.id);
    }
  }

  let pending = buildNodes(project, types, flows);
  let progress = true;
  while (pending.length > 0 && progress) {
    progress = false;
    const next: Node[] = [];
    for (const n of pending) {
      if (!n.ins.every((t) => known.has(t.id))) {
        next.push(n);
        continue;
      }
      progress = true;
      const qOut = n.outs.reduce((s, t) => s + t.q, 0);
      const qIn = n.ins.reduce((s, t) => s + t.q, 0);
      let c: number | null = null;
      const ends = n.ins.map((t) => (conc[t.id] === null || !rule.alongTube ? conc[t.id] : rule.alongTube(t.id, conc[t.id] as number)));
      const fixed = rule.fixed ? rule.fixed(n.comp, n.type) : null;
      if (fixed !== null && qOut > FLOW_EPS) {
        c = fixed;
      } else if (!n.unknown && qOut > FLOW_EPS && ends.every((v) => v !== null)) {
        if (n.type.behavior === 'filter' && !rule.passFilter) {
          c = 0;
        } else {
          const ambient = qOut - qIn > FLOW_EPS ? qOut - qIn : 0;
          const outside = ambient > 0 ? rule.source(n.comp, n.type) : 0;
          // Dividing by all the air that entered keeps the value right when part of it leaves unseen, as in a PSM.
          if (outside !== null) {
            let mixed = Math.min(rule.cap ?? Infinity, (n.ins.reduce((s, t, i) => s + t.q * (ends[i] as number), 0) + ambient * outside) / (qIn + ambient));
            // An ejector with its own orifice dilutes by its calibrated ratio, whatever the flows are.
            const e = n.type.behavior === 'diluter' && n.comp.params.needsAir === true ? ejector(n.comp, n.type) : null;
            const sample = n.ins.findIndex((t) => t.port === 'in');
            if (e?.air === 'orifice' && sample >= 0) {
              const air = n.ins.findIndex((t) => t.port === 'dil');
              const clean = air >= 0 ? (ends[air] as number) : rule.source(n.comp, n.type);
              mixed = clean === null ? NaN : (ends[sample] as number) / e.ratio + clean * (1 - 1 / e.ratio);
            }
            if (Number.isNaN(mixed)) c = null;
            else
            c = rule.through ? rule.through(n.comp, n.type, mixed, qIn + ambient, n.outs[0].id) : mixed;
          }
        }
      }
      for (const t of n.outs) {
        conc[t.id] = c;
        known.add(t.id);
      }
    }
    pending = next;
  }

  let loop = false;
  for (const n of pending) {
    for (const t of n.outs) {
      if (!known.has(t.id)) {
        conc[t.id] = null;
        loop = true;
      }
    }
  }
  for (const t of project.tubes) if (!(t.id in conc)) conc[t.id] = null;
  return { conc, loop };
}

/** A component with the tubes that carry air into and out of it. */
interface Node {
  comp: ComponentInstance;
  type: ComponentType;
  ins: { id: string; q: number; port: string }[];
  outs: { id: string; q: number; port: string }[];
  /** A tube on the component has an undetermined flow. */
  unknown: boolean;
}

function buildNodes(project: Joined, types: Map<string, ComponentType>, flows: Record<string, number | null>): Node[] {
  const nodes: Node[] = [];
  for (const comp of project.components) {
    const type = types.get(comp.typeId);
    if (!type) continue;
    const node: Node = { comp, type, ins: [], outs: [], unknown: false };
    for (const t of project.tubes) {
      const atTo = t.to.component === comp.id;
      const atFrom = t.from.component === comp.id;
      if (!atTo && !atFrom) continue;
      const q = flows[t.id];
      if (q === null) {
        node.unknown = true;
        continue;
      }
      if (q === 0) continue;
      const entering = atTo ? q > 0 : q < 0;
      (entering ? node.ins : node.outs).push({ id: t.id, q: Math.abs(q), port: atTo ? t.to.port : t.from.port });
    }
    nodes.push(node);
  }
  return nodes;
}

/** true when a component sets the pressure behind it itself, so the tubing in front of it says nothing about it. */
function setsPressure(comp: ComponentInstance, type: ComponentType): boolean {
  switch (type.behavior) {
    case 'cleanSource':
    case 'mfc':
    case 'pump':
    case 'psm':
      return true;
    case 'diluter':
      // A bridge diluter and a plain T have no driven dilution air.
      return type.params.bridge !== true && comp.params.mode !== 'line';
    default:
      return false;
  }
}

/**
 * Pressure in Pa relative to ambient at the end of each tube, from the pressure drops of the tubes on the way.
 * Air enters the setup at ambient pressure. Components are taken to have no pressure drop of their own.
 * The flows are set by the instruments and not by the pressures, so lines that meet can disagree: the lowest pressure is used.
 */
function pressureAlong(
  nodes: Node[],
  tubes: Tube<PortRef>[],
  flows: Record<string, number | null>,
  drops: Record<string, number | null>,
): Record<string, number | null> {
  const start: Record<string, number | null> = {};
  const known = new Set<string>();
  for (const t of tubes) {
    start[t.id] = null;
    if (flows[t.id] === 0) known.add(t.id);
  }
  const end = (id: string) => (start[id] === null || drops[id] === null ? null : (start[id] as number) - (drops[id] as number));

  let pending = nodes;
  let progress = true;
  while (pending.length > 0 && progress) {
    progress = false;
    const next: Node[] = [];
    for (const n of pending) {
      if (!n.ins.every((t) => known.has(t.id))) {
        next.push(n);
        continue;
      }
      progress = true;
      let p: number | null = null;
      if (!n.unknown && !setsPressure(n.comp, n.type)) {
        const values = n.ins.map((t) => end(t.id)).filter((v): v is number => v !== null);
        const qOut = n.outs.reduce((s, t) => s + t.q, 0);
        const qIn = n.ins.reduce((s, t) => s + t.q, 0);
        if (qOut - qIn > FLOW_EPS) values.push(0);
        if (values.length > 0) p = Math.min(...values);
      }
      for (const t of n.outs) {
        start[t.id] = p;
        known.add(t.id);
      }
    }
    pending = next;
  }

  const pressure: Record<string, number | null> = {};
  for (const t of tubes) pressure[t.id] = end(t.id);
  return pressure;
}

const OPPOSITE: Record<Side, Side> = { left: 'right', right: 'left', top: 'bottom', bottom: 'top' };

/**
 * What the air passes where it enters a tube from a junction: the inner diameter in mm of the tube it came from,
 * and whether it turned into a side branch. The tube with the largest flow into the junction counts as where the air came from.
 */
function tubeEntries(
  project: Joined,
  types: Map<string, ComponentType>,
  flows: Record<string, number | null>,
): Map<string, { from: number; branch: boolean }> {
  const entries = new Map<string, { from: number; branch: boolean }>();
  const tubeById = new Map(project.tubes.map((t) => [t.id, t]));
  for (const n of buildNodes(project, types, flows)) {
    if (n.type.behavior !== 'junction' || n.ins.length === 0) continue;
    const side = (tubeId: string) => {
      const t = tubeById.get(tubeId) as Tube<PortRef>;
      const port = t.to.component === n.comp.id ? t.to.port : t.from.port;
      return n.type.ports.find((p) => p.id === port)?.side;
    };
    const main = n.ins.reduce((a, b) => (b.q > a.q ? b : a));
    const mainSide = side(main.id);
    for (const out of n.outs) {
      const outSide = side(out.id);
      entries.set(out.id, {
        from: (tubeById.get(main.id) as Tube<PortRef>).diameter,
        branch: mainSide !== undefined && outSide !== undefined && outSide !== OPPOSITE[mainSide],
      });
    }
  }
  return entries;
}

/** Mean velocity in m/s for a flow in L/min through an inner diameter in mm. */
export function velocity(flowLpm: number, diameterMm: number): number | null {
  if (!(diameterMm > 0)) return null;
  const area = Math.PI * (diameterMm / 2000) ** 2;
  return Math.abs(flowLpm) / 60000 / area;
}

/** Time in s that air spends in a tube of the given length (cm) and inner diameter (mm) at a flow in L/min. */
export function residenceTime(flowLpm: number, diameterMm: number, lengthCm: number | null): number | null {
  const v = velocity(flowLpm, diameterMm);
  if (lengthCm === null || v === null || !(v > 0)) return null;
  return lengthCm / 100 / v;
}

/** Inner volume in mL of a tube of the given length (cm) and inner diameter (mm). */
export function tubeVolume(diameterMm: number, lengthCm: number | null): number | null {
  return lengthCm === null ? null : Math.PI * (diameterMm / 20) ** 2 * lengthCm;
}

/** Total dilution ratio as text: "10", "2.5", or "clean air". */
export function formatDilution(c: number | null | undefined): string {
  if (c === null || c === undefined) return '?';
  if (c <= 1e-12) return 'clean air';
  const dr = 1 / c;
  const rounded = Math.round(dr);
  if (Math.abs(dr - rounded) < 1e-6 * Math.max(1, dr)) return String(rounded);
  return dr >= 100 ? dr.toFixed(0) : dr >= 10 ? dr.toFixed(1) : dr.toFixed(2);
}

/** Concentration as text with three significant digits: "1250", "0.35", "1.20e6". */
export function formatConc(v: number | null | undefined): string {
  if (v === null || v === undefined) return '—';
  const a = Math.abs(v);
  if (a === 0) return '0';
  if (a >= 1e5 || a < 0.01) return v.toExponential(2).replace('e+', 'e');
  return String(Number(v.toPrecision(3)));
}

/** Pressure difference in Pa as text: "48 Pa", "1.09 kPa". */
export function formatPressure(pa: number | null | undefined): string {
  if (pa === null || pa === undefined) return '—';
  const a = Math.abs(pa);
  if (a >= 1000) return `${(pa / 1000).toFixed(2)} kPa`;
  return `${a >= 10 ? Math.round(pa) : Number(pa.toFixed(1))} Pa`;
}

export function formatNumber(v: number): string {
  const a = Math.abs(v);
  if (a === 0) return '0';
  if (a < 0.01) return a.toPrecision(2);
  if (a >= 100) return a.toFixed(1);
  return a.toFixed(2);
}
