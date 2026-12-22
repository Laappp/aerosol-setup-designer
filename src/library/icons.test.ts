import { describe, expect, it } from 'vitest';
import { CANVAS_HEIGHTS, ICON_ROOM, iconBox, iconOf, readIcons, readMatches, withIconRoom, withMatchedIcon } from './icons';
import { expandEntry, entryLine } from './catalog';
import { unknownIcons } from './builtin';
import { boxSize, portGeom } from '../model/geometry';
import type { ComponentInstance } from '../model/types';

const icons = readIcons({ cpc: { name: 'CPC', viewBox: '0 0 10 10', body: '<g />' }, broken: { name: 'x' } });
const cpc = expandEntry({ id: 'c1', kind: 'cpc', make: 'Acme', model: 'C1', flow: 1, cutoff: 10, icon: 'cpc' });
const plain = expandEntry({ id: 'c2', kind: 'cpc', make: 'Acme', model: 'C2', flow: 1, cutoff: 10 });
const inst = (extra: Partial<ComponentInstance> = {}): ComponentInstance => ({ id: 'a', typeId: 'c1', x: 0, y: 0, rotation: 0, label: '', params: {}, ...extra });

describe('icons', () => {
  it('reads the icons of icons.js and leaves out broken ones', () => {
    expect([...icons.keys()]).toEqual(['cpc']);
    expect(readIcons(undefined).size).toBe(0);
  });

  it('takes the icon from components.js, and keeps it in the written line', () => {
    expect(cpc.icon).toBe('cpc');
    expect(entryLine({ id: 'c1', kind: 'cpc', make: 'Acme', model: 'C1', icon: 'cpc' })).toContain("icon: 'cpc'");
    expect(() => expandEntry({ id: 'c3', kind: 'cpc', name: 'C3', flow: 1, cutoff: 10, icon: 5 as unknown as string })).toThrow('icon');
  });

  it('lets a placed component choose another icon or none', () => {
    expect(iconOf(inst(), cpc, icons)?.name).toBe('CPC');
    expect(iconOf(inst({ icon: '' }), cpc, icons)).toBeUndefined();
    expect(iconOf(inst({ icon: 'cpc' }), plain, icons)?.name).toBe('CPC');
    expect(iconOf(inst({ icon: 'unknown' }), cpc, icons)).toBeUndefined();
  });

  it('makes a box with a shown icon taller, unless its height was set', () => {
    expect(boxSize(withIconRoom(inst(), cpc, true, icons), cpc).h).toBe(cpc.height + ICON_ROOM);
    expect(boxSize(withIconRoom(inst(), cpc, false, icons), cpc).h).toBe(cpc.height);
    expect(boxSize(withIconRoom(inst(), plain, true, icons), plain).h).toBe(plain.height);
    expect(boxSize(withIconRoom(inst({ h: 100 }), cpc, true, icons), cpc).h).toBe(100);
  });

  it('draws an icon ICON_H tall, smaller when the box is too narrow for it', () => {
    const wide = { name: 'wide', viewBox: '0 0 400 100', body: '' };
    expect(iconBox(icons.get('cpc')!, 140)).toEqual({ w: 56, h: 56 });
    expect(iconBox(icons.get('cpc')!, 140, 'S')).toEqual({ w: 32, h: 32 });
    expect(iconBox(wide, 140)).toEqual({ w: 120, h: 30 });
  });

  it('draws icons with a canvas at one scale, so they keep their sizes relative to each other', () => {
    // On a 112 x 98 canvas, large draws the canvas CANVAS_HEIGHTS.L high: a drawing 56 high at 56/98 of that, one 28 high at half as much.
    const big = { name: 'big', viewBox: '20 10 70 56', frame: '0 0 112 98', body: '' };
    const small = { name: 'small', viewBox: '40 30 21 28', frame: '0 0 112 98', body: '' };
    expect(iconBox(big, 140).h).toBeCloseTo((56 * CANVAS_HEIGHTS.L) / 98);
    expect(iconBox(big, 140).w).toBeCloseTo((70 * CANVAS_HEIGHTS.L) / 98);
    expect(iconBox(small, 140).h).toBeCloseTo(iconBox(big, 140).h / 2);
    // Medium and small scale all of them alike.
    expect(iconBox(small, 140, 'S').h).toBeCloseTo((28 * CANVAS_HEIGHTS.S) / 98);
    expect(iconBox(big, 140, 'M').h / iconBox(small, 140, 'M').h).toBeCloseTo(2);
    // A box too narrow for the drawing still makes it smaller.
    expect(iconBox(big, 60)).toEqual({ w: 40, h: 32 });
    // A canvas that is not a string is not an icon.
    expect(readIcons({ x: { ...small, frame: 5 } }).size).toBe(0);
  });

  it('moves a port on the top edge out from under the icon, to beside it', () => {
    // Turned a quarter, the CPC has its inlet in the middle of the top edge.
    const c = inst({ rotation: 90 });
    expect(portGeom(withIconRoom(c, cpc, false, icons), cpc, 'in')).toMatchObject({ x: 0, dy: -1 });
    const placed = withIconRoom(c, cpc, true, icons);
    // Icon 56 wide: half of it plus a gap of 10, on the grid.
    expect(placed.clearTop).toBe(40);
    expect(portGeom(placed, cpc, 'in')).toMatchObject({ x: -40, dy: -1 });
    // A port on another edge stays where it is.
    expect(portGeom(placed, cpc, 'exhaust')).toMatchObject({ x: 0, dy: 1 });
    // A small icon (32 wide) needs less room: 16 + 10, on the grid.
    expect(withIconRoom({ ...c, iconSize: 'S' }, cpc, true, icons).clearTop).toBe(30);
  });

  it('reports entries that name an icon icons.js does not have, only when icons.js is there', () => {
    const entries = [{ id: 'c1', kind: 'cpc' as const, icon: 'cpc' }, { id: 'c9', kind: 'cpc' as const, icon: 'nope' }];
    expect(unknownIcons(entries, icons)).toEqual(['components.js: entry "c9" names the icon "nope", which icons.js does not have; it shows without an icon.']);
    expect(unknownIcons(entries, new Map())).toEqual([]);
    // A match in icons.js wins, so the name in components.js is not used and not reported.
    expect(unknownIcons(entries, icons, new Map([['c9', 'cpc']]))).toEqual([]);
  });

  it('takes the icon matched in icons.js first, else the one of the entry', () => {
    const more = readIcons({ cpc: { name: 'CPC', viewBox: '0 0 10 10', body: '' }, magic: { name: 'MAGIC', viewBox: '0 0 10 10', body: '' } });
    const matches = readMatches({ c1: 'magic', c2: 'cpc', c3: 'gone', bad: 5 });
    expect([...matches.keys()]).toEqual(['c1', 'c2', 'c3']);
    expect(withMatchedIcon(cpc, matches, more).icon).toBe('magic');
    expect(withMatchedIcon(plain, matches, more).icon).toBe('cpc');
    // No match, or a match to an icon icons.js lacks: the entry's own icon, or none.
    expect(withMatchedIcon({ ...cpc, id: 'c4' }, matches, more).icon).toBe('cpc');
    expect(withMatchedIcon({ ...cpc, id: 'c3' }, matches, more).icon).toBe('cpc');
    expect(withMatchedIcon({ ...plain, id: 'c4' }, matches, more).icon).toBeUndefined();
    expect(readMatches(undefined).size).toBe(0);
  });
});
