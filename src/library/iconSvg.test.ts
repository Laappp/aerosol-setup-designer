import { describe, expect, it } from 'vitest';
import { convertIcon, drawingBox } from './iconSvg';

const wrap = (inner: string, viewBox = '0 0 10 20') => `<?xml version='1.0' encoding='utf-8'?>\n<svg xmlns="http://www.w3.org/2000/svg" width="10px" viewBox="${viewBox}"><rect id="bounding-box" x="0" y="0" width="10" height="20" fill="none" pointer-events="all" />${inner}</svg>`;

describe('convertIcon', () => {
  it('keeps the drawing without the bounding box, cropped to what it draws', () => {
    const icon = convertIcon(wrap('<g transform="scale(2)">\n  <path d="M1 1L4 3Z" fill="#D9D9D9" stroke="#000000" stroke-width="0.5" />\n</g>'), 'i-cpc');
    // Points (2, 2) to (8, 6), plus half the stroke: 0.5 scaled by 2, halved.
    expect(icon).toEqual({ viewBox: '1.5 1.5 7 5', frame: '0 0 10 20', body: '<g transform="scale(2)"><path d="M1 1L4 3Z" fill="#D9D9D9" stroke="#000000" stroke-width="0.5" /></g>' });
  });

  it('keeps the frame of the file when the drawing cannot be measured', () => {
    expect(convertIcon(wrap('<circle cx="5" cy="5" r="2" />'), 'x').viewBox).toBe('0 0 10 20');
    expect(convertIcon(wrap('<path d="M1 1l3 3" />'), 'x').viewBox).toBe('0 0 10 20');
  });

  it('puts the prefix in front of ids and the references to them', () => {
    const icon = convertIcon(wrap('<defs><linearGradient id="fill0"><stop offset="0" stop-color="#fff" /></linearGradient></defs><rect fill="url(#fill0)" />'), 'i-dma');
    expect(icon.body).toContain('id="i-dma-fill0"');
    expect(icon.body).toContain('fill="url(#i-dma-fill0)"');
  });

  it('refuses scripts, event handlers, links, text and outside references', () => {
    expect(() => convertIcon(wrap('<script>alert(1)</script>'), 'x')).toThrow('<script>');
    expect(() => convertIcon(wrap('<path d="M0 0" onload="alert(1)" />'), 'x')).toThrow('onload');
    expect(() => convertIcon(wrap('<image href="http://example.com/a.png" />'), 'x')).toThrow('<image>');
    expect(() => convertIcon(wrap('<g>Hello</g>'), 'x')).toThrow('text');
    expect(() => convertIcon(wrap('<rect fill="url(http://example.com/#a)" />'), 'x')).toThrow('outside');
  });

  it('needs an SVG with a usable viewBox', () => {
    expect(() => convertIcon('<html></html>', 'x')).toThrow('not an SVG');
    expect(() => convertIcon(wrap('<g />', '0 0 0 5'), 'x')).toThrow('viewBox');
  });
});

describe('drawingBox', () => {
  it('follows nested transforms, rectangles and curves, and skips gradients', () => {
    const body = '<defs><linearGradient id="a"><stop offset="0" /></linearGradient></defs>'
      + '<g transform="translate(10 0)"><g transform="matrix(1 0 0 1 0 5) scale(2)"><rect x="1" y="1" width="2" height="1" /><path d="M0 0C4 0 4 4 0 4Z" /></g></g>';
    // Rect: (12, 7)-(16, 9). Curve points: (10, 5) to (18, 13).
    expect(drawingBox(body)).toEqual([10, 5, 8, 8]);
  });
});
