import { describe, expect, it } from 'vitest';
import { boxSize, portGeom, size, snapSize } from './geometry';
import type { ComponentInstance, ComponentType } from './types';

const box: ComponentType = {
  id: 'b',
  name: 'Box',
  category: 'Instruments',
  behavior: 'instrument',
  shape: 'box',
  width: 100,
  height: 60,
  ports: [
    { id: 'in', side: 'left', offset: 0.5 },
    { id: 'top', side: 'top', offset: 0.25 },
  ],
  params: {},
};

const pump: ComponentType = { ...box, id: 'p', behavior: 'pump', shape: 'pump', width: 40, height: 40 };

const inst = (extra: Partial<ComponentInstance> = {}): ComponentInstance => ({ id: 'c', typeId: 'b', x: 0, y: 0, rotation: 0, label: '', params: {}, ...extra });

describe('box size', () => {
  it('falls back to the size of the type', () => {
    expect(boxSize(inst(), box)).toEqual({ w: 100, h: 60 });
    expect(size(inst({ rotation: 90 }), box)).toEqual({ w: 100, h: 60 });
  });

  it('uses the size given to the instance', () => {
    expect(boxSize(inst({ w: 200, h: 80 }), box)).toEqual({ w: 200, h: 80 });
    // A box keeps its size when rotated.
    expect(size(inst({ w: 200, h: 80, rotation: 90 }), box)).toEqual({ w: 200, h: 80 });
  });

  it('ignores a size on a drawn symbol, and sizes that are not valid', () => {
    expect(size(inst({ w: 200, h: 80, rotation: 90 }), pump)).toEqual({ w: 40, h: 40 });
    expect(boxSize(inst({ w: 10, h: Number.NaN }), box)).toEqual({ w: 100, h: 60 });
  });

  it('snaps sizes to 20 px, at least 40', () => {
    expect(snapSize(151)).toBe(160);
    expect(snapSize(5)).toBe(40);
  });
});

describe('ports of a resized box', () => {
  it('move with the edges', () => {
    const c = inst({ w: 200, h: 80 });
    expect(portGeom(c, box, 'in')).toMatchObject({ x: -100, y: 0, dx: -1, dy: 0 });
    expect(portGeom(c, box, 'top')).toMatchObject({ x: -50, y: -40, dx: 0, dy: -1 });
  });

  it('go to the next side when rotated, on the box of the same size', () => {
    const c = inst({ w: 200, h: 80, rotation: 90 });
    // The left port goes to the top side, the top port to the right side.
    expect(portGeom(c, box, 'in')).toMatchObject({ x: 0, y: -40, dx: 0, dy: -1 });
    expect(portGeom(c, box, 'top')).toMatchObject({ x: 100, y: -20, dx: 1, dy: 0 });
  });

  it('move to the other side when mirrored', () => {
    const c = inst({ w: 200, h: 80, flip: true });
    expect(portGeom(c, box, 'top')).toMatchObject({ x: -50, y: 40, dx: 0, dy: 1 });
  });
});
