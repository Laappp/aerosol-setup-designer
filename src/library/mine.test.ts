import { beforeEach, describe, expect, it, vi } from 'vitest';
import { solve } from '../solver/solve';
import { allTypes, parseProject, projectForFile, useStore } from '../store';
import { emptyProject } from './builtin';
import type { CatalogEntry } from './catalog';
import { MINE_KEY, mergeMine, mineText, readMine } from './mine';

const st = () => useStore.getState();
const sniffer: CatalogEntry = { id: 'custom-1', kind: 'instrument', name: 'Sniffer', flow: 2.5 };
let data: Map<string, string>;

beforeEach(() => {
  data = new Map();
  vi.stubGlobal('localStorage', { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) });
  st().refreshMine();
  st().load(emptyProject());
});

describe('My components', () => {
  it('are offered in every setup, and a setup gets a copy when one is placed', () => {
    expect(st().addMine(sniffer)).toBe(true);
    expect(st().project.customTypes).toEqual([]);
    expect(allTypes(st().project, st().mine.types).map((t) => t.id)).toContain('custom-1');
    st().addComponent('custom-1', 200, 0);
    expect(st().project.customTypes.map((t) => t.id)).toEqual(['custom-1']);
    expect(allTypes(st().project, st().mine.types).filter((t) => t.id === 'custom-1')).toHaveLength(1);
    // A colleague without the component opens the file.
    const file = JSON.parse(JSON.stringify(projectForFile(st().project)));
    data.clear();
    st().refreshMine();
    expect(st().mine.types).toEqual([]);
    const opened = parseProject(file)!;
    expect(opened.customTypes.map((t) => t.name)).toEqual(['Sniffer']);
    expect(solve(opened).warnings).toEqual(solve(st().project).warnings);
  });

  it('stay in a setup that uses them when they are removed, and leave one that does not', () => {
    st().addMine(sniffer);
    st().addComponent('custom-1', 200, 0);
    st().removeMine('custom-1');
    expect(readMine()).toEqual([]);
    expect(st().project.customTypes).toHaveLength(1);
    st().addMine(sniffer);
    st().deleteSelected();
    st().removeMine('custom-1');
    expect(st().project.customTypes).toEqual([]);
  });

  it('keep what another tab added in the meantime', () => {
    st().addMine(sniffer);
    data.set(MINE_KEY, JSON.stringify([sniffer, { ...sniffer, id: 'custom-2' }]));
    st().addMine({ ...sniffer, id: 'custom-3' });
    expect(readMine().map((e) => e.id)).toEqual(['custom-1', 'custom-2', 'custom-3']);
  });

  it('say so when the browser cannot keep them', () => {
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => { throw new Error('QuotaExceededError'); } });
    expect(st().addMine(sniffer)).toBe(false);
    expect(st().importMine(mineText([sniffer]))).toBe('full');
    expect(st().mine.types).toEqual([]);
  });

  it('come along when they are pasted into another setup', () => {
    st().addMine(sniffer);
    st().addComponent('custom-1', 200, 0);
    st().copy();
    st().load(emptyProject());
    st().paste();
    expect(st().project.customTypes.map((t) => t.id)).toEqual(['custom-1']);
  });

  it('are exported and imported, also kinds the dialog does not make', () => {
    const diluter: CatalogEntry = { id: 'acme-dil20', kind: 'diluter', name: 'Acme diluter', ratio: 20, needsAir: true };
    const text = mineText([sniffer, diluter]);
    expect(st().importMine(text)).toMatchObject({ added: 2, replaced: 0, errors: [] });
    expect(st().importMine(mineText([{ ...sniffer, flow: 3 }]))).toMatchObject({ added: 0, replaced: 1 });
    expect(st().mine.types.map((t) => [t.id, t.category, t.params.flow ?? t.params.ratio])).toEqual([['custom-1', 'Instruments', 3], ['acme-dil20', 'Diluters', 20]]);
  });

  it('do not take entries from a file that would break the app', () => {
    expect(mergeMine([], 'not json')).toBeNull();
    expect(mergeMine([], JSON.stringify(emptyProject()))).toBeNull();
    const bad = [null, { ...sniffer, id: 'a', name: { x: 1 } }, { ...sniffer, id: 'b', info: 5 }, { ...sniffer, id: 'inlet' }, { ...sniffer, id: 'tsi3775' }, { ...sniffer, hidden: true }];
    const result = mergeMine([], JSON.stringify(bad))!;
    expect(result.errors).toHaveLength(5);
    expect(result.errors[1]).toBe('Import: entry "a" needs text for "name".');
    expect(result.entries).toEqual([sniffer]);
  });
});
