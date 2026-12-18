import { describe, expect, it } from 'vitest';
import { carryColorNames, colorLegend, overWhite, swatchesInUse } from './colors';
import type { ComponentInstance, Note, Project } from './types';

const comp = (id: string, fill?: string, opacity?: number): ComponentInstance => ({
  id, typeId: 'cpc', x: 0, y: 0, rotation: 0, label: '', params: {}, ...(fill ? { fill } : {}), ...(opacity !== undefined ? { opacity } : {}),
});

const textBox = (id: string, fill: string, opacity?: number): Note => ({ id, x: 0, y: 0, text: '', size: 12, box: { w: 100, h: 50, fill, opacity } });

const project = (components: ComponentInstance[], notes: Note[] = [], colorNames?: Record<string, string>): Project => ({
  version: 2, components, tubes: [], materials: [], customTypes: [], nextTube: 1, notes, ...(colorNames ? { colorNames } : {}),
});

describe('overWhite', () => {
  it('blends a color with white by its opacity', () => {
    expect(overWhite('#2563eb')).toBe('#2563eb');
    expect(overWhite('#000000', 0.5)).toBe('#808080');
    expect(overWhite('#2563EB', 0)).toBe('#ffffff');
  });

  it('gives null for a color that is not #rrggbb', () => {
    expect(overWhite('red')).toBeNull();
    expect(overWhite('#abc')).toBeNull();
  });
});

describe('swatchesInUse', () => {
  it('lists each look once, in order, without white', () => {
    const p = project([comp('a', '#dcfce7'), comp('b'), comp('c', '#DBEAFE'), comp('d', '#dcfce7'), comp('e', '#ffffff')]);
    expect(swatchesInUse(p).map((s) => s.key)).toEqual(['#dcfce7', '#dbeafe']);
  });

  it('counts a box and a text box that look the same once, and keeps fill and opacity', () => {
    const p = project([comp('a', '#000000', 0.5)], [textBox('n', '#808080'), textBox('m', '#000000', 0.25)]);
    expect(swatchesInUse(p)).toEqual([
      { key: '#808080', fill: '#000000', opacity: 0.5 },
      { key: '#bfbfbf', fill: '#000000', opacity: 0.25 },
    ]);
  });
});

describe('colorLegend', () => {
  it('shows the colors in use that have a name', () => {
    const p = project([comp('a', '#dcfce7'), comp('b', '#dbeafe')], [], { '#dbeafe': ' Institute B ', '#dcfce7': '', '#fef9c3': 'Not in use' });
    expect(colorLegend(p)).toEqual([{ key: '#dbeafe', name: 'Institute B' }]);
  });
});

describe('carryColorNames', () => {
  const names = { '#dbeafe': 'Institute A' };

  it('moves a name to the new color when its boxes change color', () => {
    const before = project([comp('a', '#dbeafe'), comp('b', '#dbeafe')], [], names);
    const after = project([comp('a', '#dcfce7'), comp('b', '#dcfce7')], [], names);
    expect(carryColorNames(before, after).colorNames).toEqual({ '#dcfce7': 'Institute A' });
  });

  it('keeps the name while the color is still in use, or when the new color has a name', () => {
    const before = project([comp('a', '#dbeafe'), comp('b', '#dbeafe')], [], names);
    expect(carryColorNames(before, project([comp('a', '#dcfce7'), comp('b', '#dbeafe')], [], names)).colorNames).toEqual(names);
    const named = { ...names, '#dcfce7': 'Institute B' };
    expect(carryColorNames(before, project([comp('a', '#dcfce7'), comp('b', '#dcfce7')], [], named)).colorNames).toEqual(named);
  });

  it('keeps the name when the color goes out of use without a new one', () => {
    const before = project([comp('a', '#dbeafe')], [], names);
    expect(carryColorNames(before, project([], [], names)).colorNames).toEqual(names);
  });
});
