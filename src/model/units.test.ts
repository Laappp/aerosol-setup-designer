import { describe, expect, it } from 'vitest';
import { formatIn, fromBase, toBase, unitLabel, unitOf } from './units';
import { mfcFlow } from '../solver/solve';
import { useStore } from '../store';
import { emptyProject } from '../library/builtin';

describe('units', () => {
  it('store a value in the first unit of its quantity and give it back in the chosen one', () => {
    expect(toBase('length', 'm', 2.5)).toBe(250);
    expect(fromBase('length', 'm', 250)).toBe(2.5);
    expect(toBase('flow', 'mL/min', 300)).toBe(0.3);
    expect(toBase('flow', 'm³/h', 3)).toBe(50);
    expect(toBase('diameter', 'in', 0.25)).toBe(6.35);
    expect(toBase('cut', 'nm', 2500)).toBe(2.5);
    expect(toBase('number', '#/L', 1000)).toBe(1);
    expect(toBase('temp', '°F', 212)).toBe(100);
    expect(fromBase('temp', 'K', 0)).toBe(273.15);
  });

  it('fall back to the stored unit for a unit of another quantity or none', () => {
    expect(unitOf('length', undefined).id).toBe('cm');
    expect(unitOf('length', 'mL').id).toBe('cm');
    expect(unitLabel('flow', 'mL/min', true)).toBe('mL min⁻¹');
  });

  it('write a value for the drawing in the chosen unit', () => {
    expect(formatIn('length', 'm', 250)).toBe('2.5 m');
    expect(formatIn('length', undefined, 45)).toBe('45 cm');
    expect(formatIn('length', 'ft', 304.8)).toBe('10 ft');
  });

  it('read an MFC set point in mL/min', () => {
    expect(mfcFlow({ flow: 500, unit: 'mL/min' })).toBe(0.5);
  });
});

describe('units in the setup', () => {
  it('keep the unit chosen for a parameter, with the value in the stored unit', () => {
    const st = () => useStore.getState();
    st().load(emptyProject());
    st().addComponent('cpc', 100, 0);
    const id = st().project.components[1].id;
    st().setParamUnit(id, 'flow', 0.3, 'mL/min');
    expect(st().project.components[1]).toMatchObject({ params: { flow: 0.3 }, units: { flow: 'mL/min' } });
    st().setParamUnit(id, 'cutoff', null, 'µm');
    expect(st().project.components[1].params.cutoff).toBeUndefined();
  });

  it('give a new tube the units of the tube edited last', () => {
    const st = () => useStore.getState();
    st().load(emptyProject());
    st().addComponent('cpc', 200, 0);
    st().addComponent('opc', 200, 100);
    const [, a, b] = st().project.components;
    st().addTube({ component: 'inlet', port: 'out' }, { component: a.id, port: 'in' });
    const first = st().project.tubes[0];
    st().patchTube(first.id, { length: 250, units: { length: 'm' } });
    st().addTube({ component: a.id, port: 'exhaust' }, { component: b.id, port: 'in' });
    expect(st().project.tubes[1].units).toEqual({ length: 'm' });
  });
});
