import { beforeEach, describe, expect, it, vi } from 'vitest';
import { emptyProject } from '../library/builtin';
import { abandonedCopies, hasCopies, removeCopy, storeCopy } from './recovery';

const BASE = 'aerosol-setup-designer:unsaved';
const copy = (time: number, name: string | null = null) => JSON.stringify({ time, name, project: emptyProject() });
let data: Map<string, string>;
let open: string[];

beforeEach(() => {
  data = new Map();
  open = [];
  vi.stubGlobal('localStorage', {
    get length() {
      return data.size;
    },
    key: (i: number) => [...data.keys()][i] ?? null,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  });
  vi.stubGlobal('navigator', { locks: { query: async () => ({ held: open.map((name) => ({ name })) }) } });
});

describe('copies of unsaved work', () => {
  it('of other tabs are not touched when this tab has nothing to keep', () => {
    data.set(`${BASE}:other`, copy(1));
    storeCopy(emptyProject(), 'a.json');
    expect(data.size).toBe(2);
    removeCopy();
    expect([...data.keys()]).toEqual([`${BASE}:other`]);
  });

  it('are offered when their tab is gone, the newest first, with the one of an earlier version', async () => {
    data.set(BASE, copy(1, 'old.json'));
    data.set(`${BASE}:open`, copy(4));
    data.set(`${BASE}:gone`, copy(3));
    data.set('aerosol-setup-designer:guide-seen', '1');
    open = [`${BASE}:open`];
    storeCopy(emptyProject(), 'mine.json');
    expect((await abandonedCopies()).map((r) => [r.key, r.name])).toEqual([[`${BASE}:gone`, null], [BASE, 'old.json']]);
  });

  it('are all offered when the browser cannot tell which tabs are open', async () => {
    vi.stubGlobal('navigator', {});
    data.set(`${BASE}:a`, copy(1));
    data.set(`${BASE}:broken`, '{');
    expect((await abandonedCopies()).map((r) => r.key)).toEqual([`${BASE}:a`]);
  });

  it('are none without storage', async () => {
    vi.stubGlobal('localStorage', undefined);
    expect(hasCopies()).toBe(false);
    expect(await abandonedCopies()).toEqual([]);
    expect(() => storeCopy(emptyProject(), null)).not.toThrow();
  });
});
