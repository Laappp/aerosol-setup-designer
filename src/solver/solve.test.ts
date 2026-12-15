import { describe, expect, it } from 'vitest';
import type { ComponentInstance, Project, Tube } from '../model/types';
import { BUILTIN_TYPES, DEFAULT_MATERIALS } from '../library/builtin';
import { exampleProject } from '../library/example';
import { expandEntry } from '../library/catalog';
import { moveSegment, nearestOnPath, pathD, pointAt, route, tubeEnds, type PortGeom } from '../model/geometry';
import { formatConc, formatDilution, residenceTime, solve, velocity } from './solve';

function builder() {
  const components: ComponentInstance[] = [];
  const tubes: Tube[] = [];
  return {
    add(id: string, typeId: string, params = {}) {
      const type = BUILTIN_TYPES.find((t) => t.id === typeId)!;
      components.push({ id, typeId, x: 0, y: 0, rotation: 0, label: id, params: { ...type.params, ...params } });
    },
    tube(id: string, from: string, to: string) {
      const [fc, fp] = from.split('.');
      const [tc, tp] = to.split('.');
      tubes.push({
        id, name: id, from: { component: fc, port: fp }, to: { component: tc, port: tp },
        materialId: 'ss', diameter: 4, length: null, waypoints: [],
      });
    },
    project(): Project {
      return { version: 2, components, tubes, materials: DEFAULT_MATERIALS, customTypes: [], nextTube: 1 };
    },
  };
}

describe('flow solver', () => {
  it('single instrument on an inlet', () => {
    const b = builder();
    b.add('in', 'inlet');
    b.add('cpc', 'cpc', { flow: 1 });
    b.tube('t1', 'in.out', 'cpc.in');
    const s = solve(b.project());
    expect(s.flows.t1).toBeCloseTo(1);
    expect(s.warnings).toEqual([]);
    expect(s.instrumentConc.cpc).toBeCloseTo(1);
  });

  it('splitter feeding three instruments: inlet flow is the sum', () => {
    const b = builder();
    b.add('in', 'inlet');
    b.add('sp', 'splitter');
    b.add('a', 'cpc', { flow: 1 });
    b.add('b', 'opc', { flow: 1.2 });
    b.add('c', 'aps', { flow: 5 });
    b.tube('t1', 'in.out', 'sp.l');
    b.tube('t2', 'sp.r', 'a.in');
    b.tube('t3', 'sp.t', 'b.in');
    b.tube('t4', 'sp.b', 'c.in');
    const s = solve(b.project());
    expect(s.flows.t1).toBeCloseTo(7.2);
    expect(s.warnings).toEqual([]);
  });

  it('reports the flow sign against the drawn direction', () => {
    const b = builder();
    b.add('in', 'inlet');
    b.add('cpc', 'cpc', { flow: 1 });
    b.tube('t1', 'cpc.in', 'in.out');
    expect(solve(b.project()).flows.t1).toBeCloseTo(-1);
  });

  it('two diluters in series multiply', () => {
    const b = builder();
    b.add('in', 'inlet');
    b.add('d1', 'diluter', { mode: 'ratio', ratio: 10 });
    b.add('d2', 'diluter', { mode: 'ratio', ratio: 8 });
    b.add('cpc', 'cpc', { flow: 0.8 });
    b.tube('t1', 'in.out', 'd1.in');
    b.tube('t2', 'd1.out', 'd2.in');
    b.tube('t3', 'd2.out', 'cpc.in');
    const s = solve(b.project());
    expect(s.flows.t1).toBeCloseTo(0.01);
    expect(s.flows.t2).toBeCloseTo(0.1);
    expect(formatDilution(s.instrumentConc.cpc)).toBe('80');
    expect(s.warnings).toEqual([]);
  });

  it('diluter with fixed internal dilution flow', () => {
    const b = builder();
    b.add('in', 'inlet');
    b.add('d', 'diluter', { mode: 'flow', dilFlow: 2 });
    b.add('i', 'generic', { flow: 2.5 });
    b.tube('t1', 'in.out', 'd.in');
    b.tube('t2', 'd.out', 'i.in');
    const s = solve(b.project());
    expect(s.flows.t1).toBeCloseTo(0.5);
    expect(formatDilution(s.instrumentConc.i)).toBe('5');
  });

  it('diluter fed by a drawn dilution line with an MFC', () => {
    const b = builder();
    b.add('in', 'inlet');
    b.add('clean', 'clean');
    b.add('mfc', 'mfc', { flow: 2 });
    b.add('d', 'diluter', { mode: 'line' });
    b.add('i', 'generic', { flow: 2.5 });
    b.tube('t1', 'in.out', 'd.in');
    b.tube('t2', 'clean.out', 'mfc.in');
    b.tube('t3', 'mfc.out', 'd.dil');
    b.tube('t4', 'd.out', 'i.in');
    const s = solve(b.project());
    expect(s.flows.t1).toBeCloseTo(0.5);
    expect(s.conc.t3).toBe(0);
    expect(formatDilution(s.instrumentConc.i)).toBe('5');
    expect(s.warnings).toEqual([]);
  });

  it('closed valve in front of an instrument is a conflict', () => {
    const b = builder();
    b.add('in', 'inlet');
    b.add('v', 'valve', { open: false });
    b.add('cpc', 'cpc', { flow: 1 });
    b.tube('t1', 'in.out', 'v.a');
    b.tube('t2', 'v.b', 'cpc.in');
    const s = solve(b.project());
    expect(s.warnings.some((w) => w.message.includes('conflict'))).toBe(true);
  });

  it('two MFCs in series with different setpoints conflict', () => {
    const b = builder();
    b.add('in', 'inlet');
    b.add('m1', 'mfc', { flow: 1 });
    b.add('m2', 'mfc', { flow: 2 });
    b.add('out', 'vent');
    b.tube('t1', 'in.out', 'm1.in');
    b.tube('t2', 'm1.out', 'm2.in');
    b.tube('t3', 'm2.out', 'out.in');
    const s = solve(b.project());
    expect(s.warnings.some((w) => w.message.includes('conflict'))).toBe(true);
  });

  it('a split between two outlets carries an excess flow of unknown size', () => {
    const b = builder();
    b.add('in', 'inlet');
    b.add('sp', 'splitter');
    b.add('v1', 'vent');
    b.add('v2', 'vent');
    b.tube('t1', 'in.out', 'sp.l');
    b.tube('t2', 'sp.r', 'v1.in');
    b.tube('t3', 'sp.b', 'v2.in');
    const s = solve(b.project());
    expect(s.flows.t1).toBeNull();
    expect(s.excess).toEqual({ t1: 1, t2: 1, t3: 1 });
    expect(s.warnings).toEqual([]);
  });

  it('an instrument samples from a line that runs from the inlet to an outlet', () => {
    const b = builder();
    b.add('in', 'inlet', { number: 5000 });
    b.add('sp', 'splitter');
    b.add('out', 'vent');
    b.add('cpc', 'cpc', { flow: 1 });
    b.tube('t1', 'in.out', 'sp.l');
    b.tube('t2', 'sp.r', 'out.in');
    b.tube('t3', 'sp.b', 'cpc.in');
    let s = solve(b.project());
    expect(s.warnings).toEqual([]);
    expect(s.flows.t3).toBeCloseTo(1);
    expect(s.flows.t1).toBeNull();
    expect(s.excess).toEqual({ t1: 1, t2: 1 });
    expect(s.instrumentConc.cpc).toBeCloseTo(1);
    expect(s.instrumentNumber.cpc).toBeCloseTo(5000);
    // With a flow set on the outlet everything is known.
    b.project().components.find((c) => c.id === 'out')!.params.flow = 4;
    s = solve(b.project());
    expect(s.flows.t1).toBeCloseTo(5);
    expect(s.flows.t2).toBeCloseTo(4);
    expect(s.excess).toEqual({});
  });

  it('an instrument exhaust into an outlet carries the sample flow', () => {
    const b = builder();
    b.add('in', 'inlet');
    b.add('cpc', 'cpc', { flow: 1 });
    b.add('out', 'vent');
    b.tube('t1', 'in.out', 'cpc.in');
    b.tube('t2', 'cpc.exhaust', 'out.in');
    const s = solve(b.project());
    expect(s.flows.t2).toBeCloseTo(1);
    expect(s.excess).toEqual({});
    expect(s.warnings).toEqual([]);
  });

  it('an MFC set point in SLPM or SCCM is converted to the volume flow at 20 °C', () => {
    const run = (params: object) => {
      const b = builder();
      b.add('air', 'clean');
      b.add('m', 'mfc', params);
      b.add('out', 'vent');
      b.tube('t1', 'air.out', 'm.in');
      b.tube('t2', 'm.out', 'out.in');
      return solve(b.project()).flows.t1;
    };
    expect(run({ flow: 2 })).toBeCloseTo(2);
    expect(run({ flow: 2, unit: 'SLPM' })).toBeCloseTo((2 * 293.15) / 273.15);
    expect(run({ flow: 500, unit: 'SCCM', stdTemp: 20 })).toBeCloseTo(0.5);
  });

  it('a vacuum or compressed air line does not change the sample flow of the instrument', () => {
    const type = expandEntry({ id: 'vcpc', kind: 'cpc', name: 'Vacuum CPC', flow: 1, cutoff: 5, aux: ['vacuum', 'air'] });
    const b = builder();
    b.add('in', 'inlet');
    b.add('pump', 'pump');
    b.add('out', 'vent');
    b.tube('t1', 'in.out', 'c.in');
    b.tube('t2', 'c.aux:vacuum', 'pump.in');
    b.tube('t3', 'pump.out', 'out.in');
    const project = b.project();
    project.customTypes = [type];
    project.components.push({ id: 'c', typeId: 'vcpc', x: 0, y: 0, rotation: 0, label: 'c', params: { ...type.params } });
    let s = solve(project);
    expect(s.warnings).toEqual([]);
    expect(s.flows.t1).toBeCloseTo(1);
    expect(s.flows.t2).toBe(0);
    expect(s.instrumentConc.c).toBeCloseTo(1);
    // A vacuum flow set on the port runs through the line.
    project.components.find((c) => c.id === 'c')!.params['aux:vacuum'] = 3;
    s = solve(project);
    expect(s.flows.t1).toBeCloseTo(1);
    expect(s.flows.t2).toBeCloseTo(3);
    expect(s.flows.t3).toBeCloseTo(3);
  });

  it('a text box is an open end that sets no flow', () => {
    const b = builder();
    b.add('cpc', 'cpc', { flow: 1 });
    b.add('sp', 'splitter');
    b.add('opc', 'opc', { flow: 1.2 });
    b.tube('t1', 'box.r2', 'sp.l');
    b.tube('t2', 'sp.r', 'cpc.in');
    b.tube('t3', 'sp.b', 'opc.in');
    const project = b.project();
    project.notes = [{ id: 'box', x: 0, y: 0, text: 'Chamber', size: 12, box: { w: 100, h: 60, ports: true } }];
    const s = solve(project);
    expect(s.warnings).toEqual([]);
    expect(s.flows.t1).toBeCloseTo(2.2);
    expect(s.instrumentConc.cpc).toBeCloseTo(1);
  });

  it('a loose tube end is an open end and is reported', () => {
    const b = builder();
    b.add('in', 'inlet');
    b.add('sp', 'splitter');
    b.add('cpc', 'cpc', { flow: 1 });
    b.tube('t1', 'in.out', 'sp.l');
    b.tube('t2', 'sp.r', 'cpc.in');
    b.tube('t3', 'sp.b', 'opc.in');
    const project = b.project();
    // The instrument on t3 was taken away after its tube was detached.
    project.tubes[2] = { ...project.tubes[2], to: { x: 200, y: 100 } };
    const s = solve(project);
    expect(s.flows.t1).toBeCloseTo(1);
    expect(s.flows.t3).toBeCloseTo(0);
    expect(s.instrumentConc.cpc).toBeCloseTo(1);
    expect(s.warnings).toEqual([{ message: 't3 has a loose end: it is open to the room', tubeId: 't3' }]);
  });

  it('a tube with two loose ends carries nothing', () => {
    const b = builder();
    b.add('in', 'inlet');
    b.add('cpc', 'cpc', { flow: 1 });
    b.tube('t1', 'in.out', 'cpc.in');
    const project = b.project();
    project.tubes.push({ id: 't2', name: 't2', from: { x: 0, y: 0 }, to: { x: 100, y: 0 }, materialId: 'ss', diameter: 4, length: 50, waypoints: [] });
    const s = solve(project);
    expect(s.flows.t1).toBeCloseTo(1);
    expect(s.flows.t2).toBeCloseTo(0);
  });

  it('a text box can be the inlet and the outlet of a setup', () => {
    const b = builder();
    b.add('sp', 'splitter');
    b.add('cpc', 'cpc', { flow: 1 });
    b.tube('t1', 'engine.r2', 'sp.l');
    b.tube('t2', 'sp.r', 'stack.l2');
    b.tube('t3', 'sp.b', 'cpc.in');
    const project = b.project();
    project.notes = [
      { id: 'engine', x: 0, y: 0, text: 'Engine', size: 12, box: { w: 100, h: 60, ports: true, role: 'inlet', params: { number: 1e6, 'gas:CO2 (ppm)': 400 } } },
      { id: 'stack', x: 300, y: 0, text: 'Stack', size: 12, box: { w: 100, h: 60, ports: true, role: 'outlet' } },
    ];
    let s = solve(project);
    expect(s.warnings).toEqual([]);
    expect(s.excess).toEqual({ t1: 1, t2: 1 });
    expect(s.instrumentNumber.cpc).toBeCloseTo(1e6);
    expect(s.gases).toEqual(['CO2 (ppm)']);
    expect(s.instrumentGas.cpc[0]).toBeCloseTo(400);
    project.notes[1].box!.params = { flow: 9 };
    s = solve(project);
    expect(s.flows.t1).toBeCloseTo(10);
    expect(s.excess).toEqual({});
  });

  it('a pass-through text box carries the flow and the sample from an inlet box to the instrument', () => {
    const b = builder();
    b.add('cpc', 'cpc', { flow: 1 });
    b.tube('t1', 'engine.r2', 'doc.l2');
    b.tube('t2', 'doc.r2', 'dpf.l2');
    b.tube('t3', 'dpf.r2', 'cpc.in');
    const project = b.project();
    const box = (id: string, role: 'inlet' | 'through', params = {}) => ({ id, x: 0, y: 0, text: id, size: 12, box: { w: 100, h: 60, ports: true, role, params } });
    project.notes = [box('engine', 'inlet', { number: 1e6 }), box('doc', 'through'), box('dpf', 'through')];
    const s = solve(project);
    expect(s.warnings).toEqual([]);
    expect([s.flows.t1, s.flows.t2, s.flows.t3]).toEqual([1, 1, 1]);
    expect(s.instrumentConc.cpc).toBeCloseTo(1);
    expect(s.instrumentNumber.cpc).toBeCloseTo(1e6);
  });

  it('an ozone generator sets the ozone of the air that leaves it', () => {
    const b = builder();
    b.add('air', 'clean');
    b.add('o3', 'o3gen', { 'gas:O3 (ppb)': 200 });
    b.add('in', 'inlet');
    b.add('sp', 'splitter');
    b.add('an', 'generic', { flow: 2 });
    b.tube('t1', 'air.out', 'm.in');
    b.add('m', 'mfc', { flow: 1 });
    b.tube('t2', 'm.out', 'o3.in');
    b.tube('t3', 'o3.out', 'sp.t');
    b.tube('t4', 'in.out', 'sp.l');
    b.tube('t5', 'sp.r', 'an.in');
    const s = solve(b.project());
    expect(s.warnings).toEqual([]);
    expect(s.gases).toEqual(['O3 (ppb)']);
    expect(s.gas.t3[0]).toBeCloseTo(200);
    // Mixed with as much inlet air, whose ozone is not set: unknown.
    expect(s.instrumentGas.an[0]).toBeNull();
  });

  it('filtered make-up air at a junction dilutes', () => {
    const b = builder();
    b.add('in', 'inlet');
    b.add('f', 'filter');
    b.add('mfc', 'mfc', { flow: 1 });
    b.add('sp', 'splitter');
    b.add('i', 'generic', { flow: 2 });
    b.tube('t1', 'in.out', 'sp.l');
    b.tube('t2', 'f.b', 'mfc.in');
    b.tube('t3', 'mfc.out', 'sp.t');
    b.tube('t4', 'sp.r', 'i.in');
    const s = solve(b.project());
    expect(s.flows.t1).toBeCloseTo(1);
    expect(formatDilution(s.instrumentConc.i)).toBe('2');
    // Two lines joined into one: the tube behind mixes them, so no warning.
    expect(s.warnings).toEqual([]);
  });

  it('3-way valve routes flow to the selected leg only', () => {
    const b = builder();
    b.add('in', 'inlet');
    b.add('v', 'valve3', { position: 'b' });
    b.add('a', 'vent');
    b.add('pump', 'pump', { fixed: true, flow: 3 });
    b.tube('t1', 'in.out', 'v.common');
    b.tube('t2', 'v.a', 'a.in');
    b.tube('t3', 'v.b', 'pump.in');
    const s = solve(b.project());
    expect(s.flows.t1).toBeCloseTo(3);
    expect(s.flows.t2).toBe(0);
    expect(s.flows.t3).toBeCloseTo(3);
  });

  it('example project matches the hand calculation', () => {
    const p = exampleProject();
    const s = solve(p);
    const byName = Object.fromEntries(p.tubes.map((t) => [t.name, s.flows[t.id]]));
    expect(byName.T1).toBeCloseTo(1.13);
    expect(byName.T3).toBeCloseTo(0.13);
    expect(byName.T4).toBeCloseTo(1.3);
    expect(byName.T6).toBeCloseTo(0.1);
    expect(byName.T9).toBeCloseTo(1.17);
    expect(formatDilution(s.instrumentConc.cpc)).toBe('1');
    expect(formatDilution(s.instrumentConc.opc)).toBe('10');
    expect(formatDilution(s.instrumentConc.smps)).toBe('80');
    expect(s.warnings).toEqual([]);
  });
});

describe('velocity', () => {
  it('1 L/min through 4 mm inner diameter', () => {
    expect(velocity(1, 4)).toBeCloseTo(1.326, 3);
  });
});

describe('flow splitter', () => {
  it('gives every connected outlet an equal share', () => {
    const b = builder();
    b.add('in', 'inlet');
    b.add('fs', 'flowsplit4');
    b.add('a', 'cpc', { flow: 1 });
    b.add('p', 'pump');
    b.add('v', 'vent');
    b.tube('t0', 'in.out', 'fs.in');
    b.tube('t1', 'fs.out1', 'a.in');
    b.tube('t2', 'fs.out2', 'p.in');
    b.tube('t3', 'p.out', 'v.in');
    const s = solve(b.project());
    expect(s.flows.t0).toBeCloseTo(2);
    expect(s.flows.t2).toBeCloseTo(1);
    expect(s.warnings).toEqual([]);
  });

  it('accepts outlets with different flows', () => {
    const b = builder();
    b.add('in', 'inlet');
    b.add('fs', 'flowsplit4');
    b.add('a', 'cpc', { flow: 1 });
    b.add('c', 'cpc', { flow: 2 });
    b.add('p', 'pump');
    b.add('v', 'vent');
    b.tube('t0', 'in.out', 'fs.in');
    b.tube('t1', 'fs.out1', 'a.in');
    b.tube('t2', 'fs.out2', 'c.in');
    b.tube('t3', 'fs.out3', 'p.in');
    b.tube('t4', 'p.out', 'v.in');
    const s = solve(b.project());
    // The free outlet takes the flow of the first one; the fourth outlet has no tube and is plugged.
    expect(s.flows.t3).toBeCloseTo(1);
    expect(s.flows.t0).toBeCloseTo(4);
    expect(s.warnings).toEqual([]);
  });
});

describe('splitter that joins and divides lines', () => {
  const unmixed = (s: ReturnType<typeof solve>, id: string) => s.warnings.filter((w) => w.componentId === id && w.message.includes('not mixed'));

  it('warns when sample and dilution air enter a splitter that feeds two instruments', () => {
    const b = builder();
    b.add('in', 'inlet', { number: 1000 });
    b.add('air', 'clean');
    b.add('m', 'mfc', { flow: 1 });
    b.add('sp', 'splitter');
    b.add('a', 'cpc', { flow: 1 });
    b.add('c', 'cpc', { flow: 1 });
    b.tube('t1', 'in.out', 'sp.l');
    b.tube('t2', 'air.out', 'm.in');
    b.tube('t3', 'm.out', 'sp.t');
    b.tube('t4', 'sp.r', 'a.in');
    b.tube('t5', 'sp.b', 'c.in');
    const s = solve(b.project());
    expect(unmixed(s, 'sp')).toHaveLength(1);
    expect(unmixed(s, 'sp')[0].message).toContain('joins 2 lines and divides into 2');
    // The values are still given, as if the air were mixed.
    expect(formatDilution(s.instrumentConc.a)).toBe('2');
    expect(s.instrumentNumber.c).toBeCloseTo(500);
  });

  it('warns when dilution air enters an outlet of a flow splitter', () => {
    const b = builder();
    b.add('in', 'inlet');
    b.add('air', 'clean');
    b.add('m', 'mfc', { flow: 0.5 });
    b.add('fs', 'flowsplit4');
    b.add('a', 'cpc', { flow: 1 });
    b.add('c', 'cpc', { flow: 1 });
    b.tube('t0', 'in.out', 'fs.in');
    b.tube('t1', 'air.out', 'm.in');
    b.tube('t2', 'm.out', 'fs.out1');
    b.tube('t3', 'fs.out2', 'a.in');
    b.tube('t4', 'fs.out3', 'c.in');
    const s = solve(b.project());
    expect(s.flows.t0).toBeCloseTo(1.5);
    expect(unmixed(s, 'fs')).toHaveLength(1);
  });

  it('does not warn when two branches of one sample join and divide again', () => {
    const b = builder();
    b.add('in', 'inlet');
    b.add('s1', 'splitter');
    b.add('s2', 'splitter');
    b.add('a', 'cpc', { flow: 1 });
    b.add('c', 'cpc', { flow: 1 });
    b.tube('t1', 'in.out', 's1.l');
    b.tube('t2', 's1.r', 's2.l');
    b.tube('t3', 's1.b', 's2.t');
    b.tube('t4', 's2.r', 'a.in');
    b.tube('t5', 's2.b', 'c.in');
    const p = b.project();
    // Fix the share of each branch so the flows are known.
    p.components.push({ id: 'fm', typeId: 'mfc', x: 0, y: 0, rotation: 0, label: 'fm', params: { flow: 0.5 } });
    p.tubes[2] = { ...p.tubes[2], to: { component: 'fm', port: 'in' } };
    p.tubes.push({ id: 't6', name: 't6', from: { component: 'fm', port: 'out' }, to: { component: 's2', port: 't' }, materialId: 'ss', diameter: 4, length: null, waypoints: [] });
    const s = solve(p);
    expect(s.flows.t2).toBeCloseTo(1.5);
    expect(unmixed(s, 's2')).toEqual([]);
  });

  it('does not warn at a pass-through text box, which can be a chamber that mixes', () => {
    const b = builder();
    b.add('in', 'inlet');
    b.add('air', 'clean');
    b.add('m', 'mfc', { flow: 1 });
    b.add('a', 'cpc', { flow: 1 });
    b.add('c', 'cpc', { flow: 1 });
    b.tube('t1', 'in.out', 'box.l2');
    b.tube('t2', 'air.out', 'm.in');
    b.tube('t3', 'm.out', 'box.t2');
    b.tube('t4', 'box.r2', 'a.in');
    b.tube('t5', 'box.b2', 'c.in');
    const project = b.project();
    project.notes = [{ id: 'box', x: 0, y: 0, text: 'Mixing chamber', size: 12, box: { w: 100, h: 60, ports: true, role: 'through' } }];
    const s = solve(project);
    expect(s.warnings).toEqual([]);
    expect(formatDilution(s.instrumentConc.a)).toBe('2');
  });
});

describe('tube results', () => {
  it('residence time is length over velocity', () => {
    // 1 L/min through 4 mm: 1.326 m/s, so 100 cm takes 0.754 s.
    expect(residenceTime(1, 4, 100)).toBeCloseTo(0.754, 3);
    expect(residenceTime(1, 4, null)).toBeNull();
    expect(residenceTime(0, 4, 100)).toBeNull();
  });
});

describe('moving a tube section', () => {
  const port = (x: number, y: number, dx: number): PortGeom => ({ x, y, dx, dy: 0, hx: x, hy: y });
  const a = port(0, 0, 1);
  const b = port(200, 100, -1);

  it('shifts the vertical part and leaves the ends on their ports', () => {
    const pts = route(a, b, []);
    expect(pts).toEqual([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 200, y: 100 }]);
    const wps = moveSegment(a, b, pts, 1, 60)!;
    expect(wps).toHaveLength(1);
    expect(route(a, b, wps)).toEqual([{ x: 0, y: 0 }, { x: 60, y: 0 }, { x: 60, y: 100 }, { x: 200, y: 100 }]);
  });

  it('does not move the sections attached to ports', () => {
    const pts = route(a, b, []);
    expect(moveSegment(a, b, pts, 0, 50)).toBeNull();
    expect(moveSegment(a, b, pts, 2, 50)).toBeNull();
  });
});

describe('expected concentration', () => {
  it('scales the inlet concentration by the dilution', () => {
    const b = builder();
    b.add('in', 'inlet', { number: 1e6, mass: 50 });
    b.add('d', 'diluter', { mode: 'ratio', ratio: 10 });
    b.add('cpc', 'cpc', { flow: 1 });
    b.tube('t1', 'in.out', 'd.in');
    b.tube('t2', 'd.out', 'cpc.in');
    const s = solve(b.project());
    expect(s.number.t1).toBeCloseTo(1e6);
    expect(s.instrumentNumber.cpc).toBeCloseTo(1e5);
    expect(s.instrumentMass.cpc).toBeCloseTo(5);
  });

  it('is unknown when the inlet has no value', () => {
    const b = builder();
    b.add('in', 'inlet');
    b.add('cpc', 'cpc', { flow: 1 });
    b.tube('t1', 'in.out', 'cpc.in');
    const s = solve(b.project());
    expect(s.instrumentNumber.cpc).toBeNull();
    expect(s.instrumentConc.cpc).toBeCloseTo(1);
  });

  it('is unknown behind a DMA, also after mixing with other air', () => {
    const b = builder();
    b.add('in', 'inlet', { number: 1e6, mass: 50 });
    b.add('sp', 'splitter');
    b.add('dma', 'dma');
    b.add('d', 'diluter', { mode: 'ratio', ratio: 10 });
    b.add('cpc', 'cpc', { flow: 1 });
    b.add('ref', 'cpc', { flow: 1 });
    b.tube('t1', 'in.out', 'sp.l');
    b.tube('t2', 'sp.r', 'dma.in');
    b.tube('t3', 'dma.out', 'd.in');
    b.tube('t4', 'd.out', 'cpc.in');
    b.tube('t5', 'sp.b', 'ref.in');
    const s = solve(b.project());
    expect(s.number.t2).toBeCloseTo(1e6);
    expect(s.number.t3).toBeNull();
    expect(s.instrumentNumber.cpc).toBeNull();
    expect(s.instrumentMass.cpc).toBeNull();
    expect(s.instrumentConc.cpc).toBeCloseTo(0.1);
    expect(s.instrumentNumber.ref).toBeCloseTo(1e6);
    expect(s.instrumentMass.ref).toBeCloseTo(50);
  });

  it('is unknown behind a component that alters the particles', () => {
    const b = builder();
    b.add('in', 'inlet', { number: 1e6, mass: 50, 'gas:CO2 (ppm)': 400 });
    b.add('cpc', 'cpc', { flow: 1 });
    b.tube('t1', 'in.out', 'ofr.in');
    b.tube('t2', 'ofr.out', 'cpc.in');
    const project = b.project();
    const ofr = expandEntry({ id: 'ofr', kind: 'conditioner', name: 'Oxidation flow reactor', volume: 13000, alters: true });
    project.customTypes.push(ofr);
    project.components.push({ id: 'ofr', typeId: 'ofr', x: 0, y: 0, rotation: 0, label: 'ofr', params: { ...ofr.params } });
    const s = solve(project);
    expect(s.instrumentNumber.cpc).toBeNull();
    expect(s.instrumentMass.cpc).toBeNull();
    expect(s.instrumentConc.cpc).toBeCloseTo(1);
    expect(s.instrumentGas.cpc[0]).toBeCloseTo(400);
  });

  it('formats with three significant digits', () => {
    expect(formatConc(1e6)).toBe('1.00e6');
    expect(formatConc(1234.5)).toBe('1230');
    expect(formatConc(null)).toBe('—');
  });
});

describe('tube drawing', () => {
  const pts = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }];

  it('rounds bends only when curved', () => {
    expect(pathD(pts, false)).toBe('M0 0L100 0L100 100');
    expect(pathD(pts, true)).toBe('M0 0L70 0Q100 0 100 30L100 100');
  });

  it('finds the path point nearest to a dragged text', () => {
    const n = nearestOnPath(pts, { x: 112, y: 50 });
    expect(n).toEqual({ x: 100, y: 50, t: 0.75 });
    expect(pointAt(pts, n.t)).toEqual({ x: 100, y: 50 });
  });
});

describe('premade diluters', () => {
  /** Inlet, ejector diluter, CPC at 1 L/min; `air` adds clean air on the dilution port, through an MFC when a flow is given. */
  const edSetup = (params: object, air: 'none' | 'direct' | number, excess = false) => {
    const b = builder();
    b.add('in', 'inlet', { number: 8000 });
    b.add('ed', 'ed', params);
    b.add('cpc', 'cpc', { flow: 1 });
    b.tube('t1', 'in.out', 'ed.in');
    b.tube('t2', 'ed.out', 'cpc.in');
    if (air !== 'none') b.add('air', 'clean');
    if (air === 'direct') b.tube('t3', 'air.out', 'ed.dil');
    if (typeof air === 'number') {
      b.add('mfc', 'mfc', { flow: air });
      b.tube('t5', 'air.out', 'mfc.in');
      b.tube('t3', 'mfc.out', 'ed.dil');
    }
    if (excess) {
      b.add('out', 'vent');
      b.tube('t4', 'ed.excess', 'out.in');
    }
    return solve(b.project());
  };

  it('ejector diluter draws its set sample flow, whatever the instruments take', () => {
    expect(edSetup({}, 'none').warnings.map((w) => w.message)).toEqual(['ed needs clean air on its dilution port']);
    const s = edSetup({}, 'direct');
    expect(s.warnings).toEqual([]);
    expect(s.flows.t1).toBeCloseTo(5);
    expect(s.flows.t2).toBeCloseTo(1);
    expect(s.flows.t3).toBeCloseTo(40);
    // The calibrated ratio of 8 sets the dilution, not the flows, which would give 9.
    expect(s.instrumentConc.cpc).toBeCloseTo(0.125);
    expect(s.instrumentNumber.cpc).toBeCloseTo(1000);
    expect(edSetup({ sampleFlow: 3 }, 'direct').flows.t1).toBeCloseTo(3);
  });

  it('ejector diluter sends what the instruments do not take to its excess port', () => {
    const s = edSetup({}, 'direct', true);
    expect(s.warnings).toEqual([]);
    expect(s.flows.t4).toBeCloseTo(44);
    expect(s.excess).toEqual({});
    expect(s.instrumentConc.cpc).toBeCloseTo(0.125);
    // The excess is known without a drawn air line too.
    expect(edSetup({}, 'none', true).flows.t4).toBeCloseTo(44);
  });

  it('ejector diluter with an MFC on its dilution air takes the ratio from the flows', () => {
    const s = edSetup({ air: 'line' }, 15, true);
    expect(s.warnings).toEqual([]);
    expect(s.flows.t1).toBeCloseTo(5);
    expect(s.flows.t3).toBeCloseTo(15);
    expect(s.flows.t4).toBeCloseTo(19);
    expect(s.instrumentConc.cpc).toBeCloseTo(0.25);
    // Without an MFC nothing sets the air flow.
    expect(edSetup({ air: 'line' }, 'direct').warnings.map((w) => w.message)).toEqual(['Flow in t3 is undetermined: nothing fixes it']);
  });

  it('ejector diluter warns when more is taken than it delivers', () => {
    const s = edSetup({ sampleFlow: 0.2, dilFlow: 0.5 }, 'direct');
    expect(s.warnings.map((w) => w.message)).toEqual(['ed delivers 0.70 L/min, but 1.00 L/min is taken from it']);
  });

  it('porous tube diluter takes its ratio from the flows, and a residence time tube adds its time', () => {
    const b = builder();
    b.add('in', 'inlet');
    b.add('ptd', 'porous');
    b.add('air', 'clean');
    b.add('mfc', 'mfc', { flow: 9 });
    b.add('rt', 'restube', { time: 12 });
    b.add('an', 'generic', { flow: 10 });
    b.tube('t1', 'in.out', 'ptd.in');
    b.tube('t2', 'air.out', 'mfc.in');
    b.tube('t3', 'mfc.out', 'ptd.dil');
    b.tube('t4', 'ptd.out', 'rt.in');
    b.tube('t5', 'rt.out', 'an.in');
    const project = b.project();
    for (const t of project.tubes) t.length = 0;
    const s = solve(project);
    expect(s.warnings).toEqual([]);
    expect(s.flows.t1).toBeCloseTo(1);
    expect(s.instrumentConc.an).toBeCloseTo(0.1);
    expect(s.instrumentTime.an).toBeCloseTo(12);
  });

  it('T diluter takes its ratio from the line flows', () => {
    const b = builder();
    b.add('in', 'inlet');
    b.add('t', 'tdil');
    b.add('mfc', 'mfc', { flow: 3 });
    b.add('air', 'clean');
    b.add('cpc', 'cpc', { flow: 4 });
    b.tube('t1', 'in.out', 't.in');
    b.tube('t2', 't.out', 'cpc.in');
    b.tube('t3', 'air.out', 'mfc.in');
    b.tube('t4', 'mfc.out', 't.dil');
    const s = solve(b.project());
    expect(s.flows.t1).toBeCloseTo(1);
    expect(s.instrumentConc.cpc).toBeCloseTo(0.25);
  });
});

describe('PSM', () => {
  it('warns until a CPC is on its outlet, and passes the concentration on', () => {
    const b = builder();
    b.add('in', 'inlet', { number: 1000 });
    b.add('psm', 'a10');
    b.tube('t1', 'in.out', 'psm.in');
    expect(solve(b.project()).warnings.map((w) => w.message)).toEqual(['psm needs a CPC on its outlet']);
    b.add('cpc', 'a20');
    b.tube('t2', 'psm.out', 'cpc.in');
    const s = solve(b.project());
    expect(s.warnings).toEqual([]);
    expect(s.flows.t1).toBeCloseTo(2.5);
    expect(s.flows.t2).toBeCloseTo(1);
    expect(s.instrumentNumber.cpc).toBeCloseTo(1000);
  });

  it('does not accept an instrument that is not a CPC', () => {
    const b = builder();
    b.add('in', 'inlet');
    b.add('psm', 'a10');
    b.add('opc', 'opc');
    b.tube('t1', 'in.out', 'psm.in');
    b.tube('t2', 'psm.out', 'opc.in');
    expect(solve(b.project()).warnings.some((w) => w.componentId === 'psm')).toBe(true);
  });
});

describe('bridge diluter', () => {
  it('keeps the flow and divides the concentration by its ratio', () => {
    const b = builder();
    b.add('in', 'inlet', { number: 1e4 });
    b.add('bd', 'bd');
    b.add('cpc', 'cpc', { flow: 1 });
    b.tube('t1', 'in.out', 'bd.in');
    b.tube('t2', 'bd.out', 'cpc.in');
    const s = solve(b.project());
    expect(s.warnings).toEqual([]);
    expect(s.flows.t1).toBeCloseTo(1);
    expect(s.instrumentConc.cpc).toBeCloseTo(0.1);
    expect(s.instrumentNumber.cpc).toBeCloseTo(1000);
  });
});

describe('transport to the instrument', () => {
  const setup = (length: number | null) => {
    const b = builder();
    b.add('in', 'inlet');
    b.add('buf', 'buffer', { volume: 1000 });
    b.add('cpc', 'cpc', { flow: 1 });
    b.tube('t1', 'in.out', 'buf.in');
    b.tube('t2', 'buf.out', 'cpc.in');
    const p = b.project();
    for (const t of p.tubes) t.length = length;
    return p;
  };

  it('adds tube residence times and the buffer volume', () => {
    const s = solve(setup(100));
    // Two tubes of 0.754 s and 1 L at 1 L/min = 60 s.
    expect(s.time.t1).toBeCloseTo(0.754, 3);
    expect(s.instrumentTime.cpc).toBeCloseTo(61.508, 2);
  });

  it('is unknown when a length is missing', () => {
    const s = solve(setup(null));
    expect(s.instrumentTime.cpc).toBeNull();
    expect(s.instrumentPen.cpc).toEqual([null, null, null]);
  });

  it('multiplies the penetration of the tubes on the way', () => {
    const s = solve(setup(100));
    expect(s.sizes).toEqual([10, 100, 1000]);
    // 10 nm through 1 m at 1 L/min loses about 11 % by diffusion.
    expect(s.tubePen.t1[0]).toBeCloseTo(0.89, 2);
    expect(s.instrumentPen.cpc[0]).toBeCloseTo(s.tubePen.t1[0]! * s.tubePen.t2[0]!, 6);
    expect(s.tubePen.t1[1]).toBeGreaterThan(0.99);
  });

  it('dilution air does not shorten the sample time', () => {
    const b = builder();
    b.add('in', 'inlet');
    b.add('d', 'diluter', { mode: 'ratio', ratio: 10 });
    b.add('cpc', 'cpc', { flow: 1 });
    b.tube('t1', 'in.out', 'd.in');
    b.tube('t2', 'd.out', 'cpc.in');
    const p = b.project();
    for (const t of p.tubes) t.length = 100;
    const s = solve(p);
    expect(s.instrumentTime.cpc).toBeCloseTo(7.54 + 0.754, 2);
  });

  it('a cyclone removes sizes above its cut-off', () => {
    const b = builder();
    b.add('in', 'inlet');
    b.add('cy', 'cyclone', { cut: 0.5 });
    b.add('cpc', 'cpc', { flow: 1 });
    b.tube('t1', 'in.out', 'cy.in');
    b.tube('t2', 'cy.out', 'cpc.in');
    const p = b.project();
    for (const t of p.tubes) t.length = 10;
    const s = solve(p);
    expect(s.instrumentPen.cpc[1]).toBeGreaterThan(0.99);
    expect(s.instrumentPen.cpc[2]).toBe(0);
  });

  it('Reynolds number of 1 L/min in 4 mm is laminar', () => {
    const s = solve(setup(100));
    expect(s.reynolds.t1).toBeCloseTo(353, 0);
  });
});

describe('pressure', () => {
  const line = (flow: number, length: number | null, middle = 'buffer') => {
    const b = builder();
    b.add('in', 'inlet');
    b.add('mid', middle, middle === 'mfc' ? { flow } : {});
    b.add('cpc', 'cpc', { flow });
    b.tube('t1', 'in.out', 'mid.in');
    b.tube('t2', 'mid.out', 'cpc.in');
    const p = b.project();
    for (const t of p.tubes) t.length = length;
    return p;
  };

  it('laminar drop follows Hagen–Poiseuille', () => {
    // 128 µ L Q / (π d⁴) for 1 L/min through 1 m of 4 mm tube.
    expect(solve(line(1, 100)).pressureDrop.t1).toBeCloseTo(48.0, 0);
  });

  it('turbulent drop is much larger than the laminar formula gives', () => {
    const drop = solve(line(10, 100)).pressureDrop.t1!;
    expect(drop).toBeGreaterThan(1000);
    expect(drop).toBeLessThan(1200);
  });

  it('adds the drops of the tubes on the way to the instrument', () => {
    const s = solve(line(1, 100));
    expect(s.instrumentPressure.cpc).toBeCloseTo(-(s.pressureDrop.t1! + s.pressureDrop.t2!), 6);
    expect(s.warnings).toEqual([]);
  });

  it('is unknown without a length and behind an MFC', () => {
    expect(solve(line(1, null)).instrumentPressure.cpc).toBeNull();
    expect(solve(line(1, 100, 'mfc')).instrumentPressure.cpc).toBeNull();
  });

  it('warns when an instrument samples far below ambient pressure', () => {
    const s = solve(line(10, 500));
    expect(s.instrumentPressure.cpc!).toBeLessThan(-5000);
    expect(s.warnings.some((w) => w.componentId === 'cpc' && w.message.includes('below ambient'))).toBe(true);
  });
});

describe('inertial losses', () => {
  // Sizes in nm: one that follows the air and one that does not.
  const sizes = [100, 10000];
  const tee = (change: (p: Project) => void = () => {}) => {
    const b = builder();
    b.add('in', 'inlet');
    b.add('sp', 'splitter');
    b.add('a', 'cpc', { flow: 1 });
    b.add('b', 'cpc', { flow: 1 });
    b.tube('t1', 'in.out', 'sp.l');
    b.tube('straight', 'sp.r', 'a.in');
    b.tube('side', 'sp.t', 'b.in');
    const p = { ...b.project(), lossSizes: sizes };
    for (const t of p.tubes) t.length = 10;
    change(p);
    return solve(p);
  };

  it('a bend removes coarse particles and leaves fine ones', () => {
    const plain = tee();
    const bent = tee((p) => (p.tubes[0].bends = 1));
    expect(bent.tubePen.t1[0]).toBeCloseTo(plain.tubePen.t1[0]!, 4);
    // Stokes number 0.20 at 2 L/min in 4 mm.
    expect(bent.tubePen.t1[1]! / plain.tubePen.t1[1]!).toBeLessThan(0.7);
    expect(tee((p) => (p.tubes[0].bends = 2)).tubePen.t1[1]!).toBeLessThan(bent.tubePen.t1[1]!);
  });

  it('the side outlet of a splitter counts as one bend, the straight outlet as none', () => {
    const s = tee();
    expect(s.tubePen.side[1]!).toBeLessThan(s.tubePen.straight[1]!);
    const bent = tee((p) => (p.tubes[1].bends = 1));
    expect(bent.tubePen.straight[1]).toBeCloseTo(s.tubePen.side[1]!, 6);
    expect(s.instrumentPen.b[1]).toBeCloseTo(s.tubePen.t1[1]! * s.tubePen.side[1]!, 6);
  });

  it('a step to a narrower tube at a splitter loses coarse particles', () => {
    const same = tee();
    const wide = tee((p) => (p.tubes[0].diameter = 8));
    expect(wide.tubePen.straight[1]!).toBeLessThan(same.tubePen.straight[1]!);
    expect(wide.tubePen.straight[0]).toBeCloseTo(same.tubePen.straight[0]!, 3);
    // A wider tube behind the splitter is not a contraction.
    const narrowFeed = tee((p) => (p.tubes[0].diameter = 2));
    expect(narrowFeed.tubePen.straight[1]).toBeCloseTo(same.tubePen.straight[1]!, 6);
  });
});

describe('dilution air line without a length', () => {
  it('does not hide the time and penetration at the instrument', () => {
    const b = builder();
    b.add('in', 'inlet');
    b.add('t', 'tdil');
    b.add('mfc', 'mfc', { flow: 3 });
    b.add('air', 'clean');
    b.add('cpc', 'cpc', { flow: 4 });
    b.tube('t1', 'in.out', 't.in');
    b.tube('t2', 't.out', 'cpc.in');
    b.tube('t3', 'air.out', 'mfc.in');
    b.tube('t4', 'mfc.out', 't.dil');
    const p = b.project();
    p.tubes[0].length = 100;
    p.tubes[1].length = 100;
    const s = solve(p);
    // 1 L/min then 4 L/min through 1 m of 4 mm tube.
    expect(s.instrumentTime.cpc).toBeCloseTo(0.754 + 0.754 / 4, 3);
    expect(s.instrumentPen.cpc[0]).not.toBeNull();
  });
});

describe('component library', () => {
  it('has one type per id, and ports the solver knows for each behavior', () => {
    const ids = BUILTIN_TYPES.map((t) => t.id);
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
    for (const t of BUILTIN_TYPES) {
      // Supply ports and the optional exhaust port are extras.
      const ports = t.ports.filter((p) => !p.aux).map((p) => p.id);
      if (t.behavior === 'diluter') expect(ports, t.id).toEqual(t.params.needsAir === true ? ['in', 'out', 'dil', 'excess'] : ['in', 'out', 'dil']);
      if (t.behavior === 'dma' || t.behavior === 'mfc' || t.behavior === 'psm') expect(ports, t.id).toEqual(['in', 'out']);
      if (t.behavior === 'instrument') expect(ports, t.id).toContain('in');
      if (t.behavior === 'cleanSource') expect(ports, t.id).toEqual(['out']);
    }
  });

  it('a gas cylinder dilutes the sample and adds its own gas', () => {
    const b = builder();
    b.add('in', 'inlet', { 'gas:CO2 (ppm)': 400 });
    b.add('cyl', 'gascyl', { 'gas:CO2 (ppm)': 2000 });
    b.add('mfc', 'mfc', { flow: 1 });
    b.add('t', 'tdil');
    b.add('an', 'li850', { flow: 2 });
    b.tube('t1', 'in.out', 't.in');
    b.tube('t2', 'cyl.out', 'mfc.in');
    b.tube('t3', 'mfc.out', 't.dil');
    b.tube('t4', 't.out', 'an.in');
    const s = solve(b.project());
    expect(s.instrumentGas.an[0]).toBeCloseTo(1200);
    expect(s.instrumentConc.an).toBeCloseTo(0.5);
    expect(s.warnings).toEqual([]);
  });
});

describe('gas concentrations', () => {
  it('clean air dilutes a gas, a filter and a bridge diluter do not', () => {
    const b = builder();
    b.add('in', 'inlet', { 'gas:CO2 (ppm)': 400 });
    b.add('f', 'filter');
    b.add('bd', 'bd');
    b.add('d', 'diluter', { mode: 'ratio', ratio: 4 });
    b.add('an', 'li850');
    b.tube('t1', 'in.out', 'f.a');
    b.tube('t2', 'f.b', 'bd.in');
    b.tube('t3', 'bd.out', 'd.in');
    b.tube('t4', 'd.out', 'an.in');
    const s = solve(b.project());
    expect(s.gases).toEqual(['CO2 (ppm)']);
    expect(s.gas.t3[0]).toBeCloseTo(400);
    expect(s.instrumentGas.an[0]).toBeCloseTo(100);
    // Particles are removed by the filter.
    expect(s.instrumentConc.an).toBe(0);
  });

  const mixed = (cleanParams: Record<string, number>) => {
    const b = builder();
    b.add('in', 'inlet', { 'gas:CO2 (ppm)': 800 });
    b.add('air', 'clean', cleanParams);
    b.add('mfc', 'mfc', { flow: 1 });
    b.add('t', 'tdil');
    b.add('an', 'cpc', { flow: 2 });
    b.tube('t1', 'in.out', 't.in');
    b.tube('t2', 'air.out', 'mfc.in');
    b.tube('t3', 'mfc.out', 't.dil');
    b.tube('t4', 't.out', 'an.in');
    const p = b.project();
    // The clean air line has no length.
    for (const t of p.tubes) t.length = t.id === 't1' || t.id === 't4' ? 10 : null;
    return solve(p);
  };

  it('a clean gas source carries the gases set on it', () => {
    const s = mixed({ 'gas:CO2 (ppm)': 400, 'gas:NO (ppb)': 50 });
    expect(s.gases).toEqual(['CO2 (ppm)', 'NO (ppb)']);
    expect(s.instrumentGas.an[0]).toBeCloseTo(600);
    // The inlet does not list NO, so its share is unknown.
    expect(s.instrumentGas.an[1]).toBeNull();
    expect(s.gas.t3[1]).toBeCloseTo(50);
  });

  it('a clean gas source without the gas has none, and its line needs no length', () => {
    const s = mixed({});
    expect(s.instrumentGas.an[0]).toBeCloseTo(400);
    expect(s.instrumentConc.an).toBeCloseTo(0.5);
    expect(s.instrumentPen.an[0]).not.toBeNull();
    expect(s.instrumentTime.an).not.toBeNull();
  });
});

describe('tube routing', () => {
  it('two ports on the same spot still give a line', () => {
    const a: PortGeom = { x: 0, y: 0, dx: 1, dy: 0, hx: 0, hy: 0 };
    const b: PortGeom = { x: 0, y: 0, dx: -1, dy: 0, hx: 0, hy: 0 };
    expect(route(a, b, []).length).toBeGreaterThan(1);
  });

  it('a loose end faces the next point of the path', () => {
    const port: PortGeom = { x: 0, y: 0, dx: 1, dy: 0, hx: 0, hy: 0 };
    const { a, b } = tubeEnds(port, { x: 100, y: 200 }, []);
    expect(a).toBe(port);
    expect(b).toMatchObject({ x: 100, y: 200, dx: 0, dy: -1 });
    const pts = route(a, b, []);
    expect(pts[0]).toEqual({ x: 0, y: 0 });
    expect(pts[pts.length - 1]).toEqual({ x: 100, y: 200 });
    // With a bend point the loose end faces it instead.
    expect(tubeEnds(port, { x: 100, y: 200 }, [{ x: 300, y: 200 }]).b).toMatchObject({ dx: 1, dy: 0 });
  });
});
