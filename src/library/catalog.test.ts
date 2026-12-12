import { beforeEach, describe, expect, it } from 'vitest';
import { endOn, type Project } from '../model/types';
import { solve } from '../solver/solve';
import { parseProject, projectForFile, useStore } from '../store';
import { BUILTIN_TYPES, CATALOG_ERRORS, CORE_TYPES, DEFAULT_MATERIALS, emptyProject } from './builtin';
import { entryLine, expandEntry, readCatalog, type CatalogEntry } from './catalog';
import { exampleProject } from './example';

const listed = (globalThis as { SETUP_COMPONENTS?: CatalogEntry[] }).SETUP_COMPONENTS!;

describe('components.js', () => {
  it('is read without errors, with one type per id', () => {
    expect(CATALOG_ERRORS).toEqual([]);
    expect(BUILTIN_TYPES.length).toBe(CORE_TYPES.length + listed.length);
    const ids = BUILTIN_TYPES.map((t) => t.id);
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
  });

  it('gives every component a name and a description', () => {
    for (const e of listed) {
      const t = expandEntry(e);
      expect(t.name, e.id).not.toBe('');
      expect(t.info, e.id).toBeTruthy();
    }
  });
});

describe('reading the component list', () => {
  it('reports a missing file and a file that is not a list', () => {
    expect(readCatalog(undefined).errors[0]).toContain('not found');
    expect(readCatalog({}).errors[0]).toContain('does not hold a list');
    expect(readCatalog(undefined).types).toEqual([]);
  });

  it('leaves out a bad entry and says which one', () => {
    const { types, errors } = readCatalog([
      { id: 'good', kind: 'instrument', name: 'Good', flow: 1 },
      { id: 'noflow', kind: 'instrument', name: 'No flow' },
      { id: 'what', kind: 'gadget', name: 'Unknown kind', flow: 1 },
      { kind: 'instrument', name: 'No id', flow: 1 },
      { id: 'noname', kind: 'instrument', flow: 1 },
      { id: 'good', kind: 'cpc', name: 'Same id', flow: 1, cutoff: 5 },
      { id: 'inlet', kind: 'instrument', name: 'Id of a basic part', flow: 1 },
    ], ['inlet']);
    expect(types.map((t) => t.id)).toEqual(['good']);
    expect(errors).toHaveLength(6);
    expect(errors[0]).toContain('"noflow"');
    expect(errors[0]).toContain('"flow"');
    expect(errors[1]).toContain('unknown kind "gadget"');
    expect(errors[2]).toContain('number 4');
    expect(errors[4]).toContain('already has');
  });

  it('builds each kind with the ports the solver looks for', () => {
    const ports = (e: CatalogEntry) => expandEntry(e).ports.map((p) => p.id);
    // The exhaust port is always there; without "exhaust" it shows with the utility ports only.
    expect(ports({ id: 'a', kind: 'instrument', name: 'A', flow: 1 })).toEqual(['in', 'exhaust']);
    expect(expandEntry({ id: 'a', kind: 'instrument', name: 'A', flow: 1 }).ports[1].aux).toBe('exhaust');
    expect(expandEntry({ id: 'a', kind: 'instrument', name: 'A', flow: 1, exhaust: true }).ports[1].aux).toBeUndefined();
    const aux = expandEntry({ id: 'a', kind: 'psm', name: 'A', flow: 1, sizeMin: 1, sizeMax: 4, aux: ['vacuum', 'air'] });
    expect(aux.ports.map((p) => [p.id, p.side, Math.round((p.offset - 0.5) * aux.width)])).toEqual([
      ['in', 'left', 0], ['out', 'right', 0], ['aux:vacuum', 'bottom', -20], ['aux:air', 'bottom', 20],
    ]);
    expect(() => expandEntry({ id: 'a', kind: 'instrument', name: 'A', flow: 1, aux: ['water' as 'air'] })).toThrow();
    expect(ports({ id: 'a', kind: 'instrument', name: 'A', flow: 1, inlet: 'top', exhaust: true })).toEqual(['in', 'exhaust']);
    expect(expandEntry({ id: 'a', kind: 'instrument', name: 'A', flow: 1, inlet: 'top', exhaust: true }).ports[1].side).toBe('bottom');
    expect(ports({ id: 'a', kind: 'dma', name: 'A', sizeMin: 10, sizeMax: 100 })).toEqual(['in', 'out']);
    expect(ports({ id: 'a', kind: 'conditioner', name: 'A', cut: 2.5 })).toEqual(['in', 'out']);
    expect(ports({ id: 'a', kind: 'diluter', name: 'A', ratio: 10, bridge: true })).toEqual(['in', 'out', 'dil']);
    expect(expandEntry({ id: 'a', kind: 'diluter', name: 'A', line: true }).params).toEqual({ mode: 'line' });
    expect(ports({ id: 'a', kind: 'source', name: 'A' })).toEqual(['out']);
    expect(expandEntry({ id: 'a', kind: 'cpc', make: 'M', model: 'X', flow: 1, cutoff: 7 })).toMatchObject({ name: 'M X', make: 'M', kind: 'cpc', params: { flow: 1, cutoff: 7 } });
  });

  it('writes an entry as a line that reads back to the same entry', () => {
    const entry: CatalogEntry = { id: 'x1', kind: 'cpc', make: "O'Brien", model: 'CPC 1', flow: 0.3, cutoff: 4, exhaust: true, info: 'Counts.' };
    const line = entryLine(entry);
    expect(line).toBe("  { id: 'x1', kind: 'cpc', make: 'O\\'Brien', model: 'CPC 1', flow: 0.3, cutoff: 4, exhaust: true, info: 'Counts.' },");
    expect(new Function(`return [${line}]`)()[0]).toEqual(entry);
  });
});

describe('setup files', () => {
  const core = new Set(CORE_TYPES.map((t) => t.id));

  it('carry the components they use, so they open without components.js', () => {
    const file = projectForFile(exampleProject());
    expect(file.customTypes.map((t) => t.id).sort()).toEqual(['tsi3330', 'tsi3775', 'tsi3938']);
    // Opened where only the basic parts exist, the saved definitions are kept and the flows still solve.
    const opened = parseProject(JSON.parse(JSON.stringify(file)), core)!;
    expect(opened.customTypes).toHaveLength(3);
    const types = new Map([...CORE_TYPES, ...opened.customTypes].map((t) => [t.id, t]));
    expect(solve(opened, types).flows.t1).toBeCloseTo(solve(exampleProject()).flows.t1!);
    expect(solve(opened, types).warnings).toEqual([]);
  });

  it('drop a saved definition that components.js has, and keep custom instruments', () => {
    const custom = { ...expandEntry({ id: 'custom-1', kind: 'instrument', name: 'Mine', flow: 2 }), custom: true };
    const project: Project = { ...exampleProject(), customTypes: [custom] };
    const file = projectForFile(project);
    expect(file.customTypes.map((t) => t.id)).toContain('custom-1');
    const opened = parseProject(JSON.parse(JSON.stringify(file)))!;
    expect(opened.customTypes.map((t) => t.id)).toEqual(['custom-1']);
  });

  it('keep the place of the tubing legend', () => {
    const project: Project = { version: 2, components: [], tubes: [], materials: DEFAULT_MATERIALS, customTypes: [], nextTube: 1, legend: { x: 40, y: -20 } };
    expect(parseProject(JSON.parse(JSON.stringify(project)))!.legend).toEqual({ x: 40, y: -20 });
  });
});

describe('unsaved changes', () => {
  const st = () => useStore.getState();
  const unsaved = () => st().project !== st().saved;
  beforeEach(() => st().load(emptyProject()));

  it('are none after loading, some after an edit, and none after undoing it', () => {
    expect(unsaved()).toBe(false);
    st().addComponent('filter', 100, 0);
    expect(unsaved()).toBe(true);
    st().undo();
    expect(unsaved()).toBe(false);
  });

  it('are cleared by a save, which also remembers the file', () => {
    st().addComponent('filter', 100, 0);
    const written = st().project;
    st().addComponent('vent', 200, 0);
    // The write finished after a further change was made: that change is still unsaved.
    st().markSaved(written, { name: 'a.json', handle: null });
    expect(st().file?.name).toBe('a.json');
    expect(unsaved()).toBe(true);
    st().markSaved(st().project);
    expect(unsaved()).toBe(false);
    expect(st().file?.name).toBe('a.json');
  });

  it('loading a setup clears the undo history and switches autosave off', () => {
    st().addComponent('filter', 100, 0);
    st().setAutosave(true);
    st().load(exampleProject(), { name: 'b.json', handle: null });
    expect(st().past).toEqual([]);
    expect(st().autosave).toBe(false);
    expect(st().file?.name).toBe('b.json');
    expect(unsaved()).toBe(false);
  });
});

describe('a diluter placed before its type was changed', () => {
  const comp = (id: string, typeId: string, params: Project['components'][number]['params']) => ({ id, typeId, x: 0, y: 0, rotation: 0 as const, label: id, params });
  const tube = (id: string, from: string, to: string) => {
    const [fc, fp] = from.split('.');
    const [tc, tp] = to.split('.');
    return { id, name: id, from: { component: fc, port: fp }, to: { component: tc, port: tp }, materialId: 'ss', diameter: 4, length: null, waypoints: [] };
  };
  const setup = (air: number): Project => ({
    ...emptyProject(),
    components: [
      comp('in', 'inlet', {}),
      // As it was saved while the porous tube diluter was still an ejector type.
      comp('ptd', 'porous', { mode: 'ratio', ratio: 12, needsAir: true, sampleFlow: 5, dilFlow: 40, air: 'orifice' }),
      comp('air', 'clean', {}), comp('mfc', 'mfc', { flow: air }), comp('an', 'generic', { flow: 10 }),
      comp('d', 'diluter', { mode: 'flow', ratio: 10, dilFlow: 1 }), comp('ed', 'ed', { mode: 'ratio', ratio: 8, needsAir: true }),
    ],
    tubes: [tube('t1', 'in.out', 'ptd.in'), tube('t2', 'air.out', 'mfc.in'), tube('t3', 'mfc.out', 'ptd.dil'), tube('t4', 'ptd.out', 'an.in')],
  });

  it('follows its type when the setup is opened', () => {
    const opened = parseProject(JSON.parse(JSON.stringify(setup(9))))!;
    const params = (id: string) => opened.components.find((c) => c.id === id)!.params;
    expect(params('ptd').mode).toBe('line');
    expect(params('ptd').needsAir).toBeUndefined();
    expect(params('d').mode).toBe('flow');
    expect(params('ed').needsAir).toBe(true);
    // The sample flow is what the instrument takes minus the dilution air.
    expect(solve(opened).flows.t1).toBeCloseTo(1);
    expect(solve(parseProject(JSON.parse(JSON.stringify(setup(6))))!).flows.t1).toBeCloseTo(4);
  });

  it('is left as it is when nothing differs', () => {
    const opened = parseProject(JSON.parse(JSON.stringify(setup(9))))!;
    useStore.getState().load(opened);
    expect(useStore.getState().project.components).toBe(opened.components);
  });
});

describe('copy and paste', () => {
  it('copies a selected text box beside the original', () => {
    const st = () => useStore.getState();
    st().load({ ...emptyProject(), notes: [{ id: 'n', x: 100, y: 100, text: 'Chamber', size: 12, box: { w: 100, h: 60, fill: '#dbeafe', ports: true } }] });
    st().select({ kind: 'note', id: 'n' });
    st().copy();
    st().paste();
    const notes = st().project.notes!;
    expect(notes).toHaveLength(2);
    expect(notes[1]).toMatchObject({ x: 140, y: 140, text: 'Chamber', box: { w: 100, h: 60, fill: '#dbeafe', ports: true } });
    expect(notes[1].id).not.toBe('n');
    expect(st().selection).toEqual({ kind: 'note', id: notes[1].id });
  });

  it('selects, copies and deletes text boxes together with components and the tubes between them', () => {
    const st = () => useStore.getState();
    st().load({
      ...emptyProject(),
      notes: [{ id: 'n', x: 100, y: 100, text: 'Engine', size: 12, box: { w: 100, h: 60, ports: true, role: 'inlet' } }],
      tubes: [{ id: 't', name: 'T1', from: { component: 'n', port: 'r2' }, to: { component: 'inlet', port: 'out' }, materialId: 'ss', diameter: 4, length: null, waypoints: [] }],
    });
    st().selectAll();
    expect(st().multi).toEqual(['inlet', 'n']);
    st().copy();
    st().paste();
    const p = st().project;
    expect(p.notes).toHaveLength(2);
    expect(p.tubes).toHaveLength(2);
    expect(endOn(p.tubes[1].from)).toBe(p.notes![1].id);
    expect(st().multi).toHaveLength(2);
    st().deleteSelected();
    expect(st().project.notes).toHaveLength(1);
    expect(st().project.tubes).toHaveLength(1);
  });
});

describe('loose tube ends', () => {
  it('swaps the instrument on a tube by detaching its end and connecting it again', () => {
    const st = () => useStore.getState();
    const base = emptyProject();
    st().load({
      ...base,
      components: [...base.components, { id: 'a', typeId: 'cpc', x: 200, y: 0, rotation: 0, label: 'A', params: { flow: 1 } }],
      tubes: [{ id: 't', name: 'T1', from: { component: 'inlet', port: 'out' }, to: { component: 'a', port: 'in' }, materialId: 'ss', diameter: 4, length: 120, waypoints: [] }],
    });
    st().setTubeEnd('t', 'to', { x: 300, y: 100 });
    st().select({ kind: 'component', id: 'a' });
    st().deleteSelected();
    // The tube no longer ends on the instrument, so it stays.
    expect(st().project.tubes).toHaveLength(1);
    st().addComponent('opc', 200, 0);
    const opc = st().project.components.find((c) => c.typeId === 'opc')!;
    st().setTubeEnd('t', 'to', { component: opc.id, port: 'in' });
    expect(st().project.tubes[0]).toMatchObject({ length: 120, to: { component: opc.id, port: 'in' } });
    expect(solve(st().project).flows.t).toBeCloseTo(1.2);
    st().undo();
    expect(st().project.tubes[0].to).toEqual({ x: 300, y: 100 });
  });

  it('a tube with a loose end is kept in the file and opens again', () => {
    const base = emptyProject();
    const project: Project = {
      ...base,
      tubes: [{ id: 't', name: 'T1', from: { component: 'inlet', port: 'out' }, to: { x: 100, y: 40 }, materialId: 'ss', diameter: 4, length: null, waypoints: [] }],
    };
    const back = parseProject(JSON.parse(JSON.stringify(projectForFile(project))))!;
    expect(back.tubes[0].to).toEqual({ x: 100, y: 40 });
  });
});
