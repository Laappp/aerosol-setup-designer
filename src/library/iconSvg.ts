/**
 * Turns one SVG file of an icon set into what icons.js stores: its viewBox and the markup inside it.
 * Only plain drawing elements and attributes are let through, so an icon can be put into the page as markup.
 * Used by scripts/build-icons.ts; it imports nothing, so Node can run it directly.
 */

const ELEMENTS = new Set(['g', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'defs', 'linearGradient', 'radialGradient', 'stop']);

const ATTRIBUTES = new Set([
  'id', 'd', 'x', 'y', 'width', 'height', 'rx', 'ry', 'cx', 'cy', 'r', 'x1', 'y1', 'x2', 'y2', 'points', 'transform',
  'fill', 'fill-rule', 'fill-opacity', 'opacity', 'stroke', 'stroke-width', 'stroke-linejoin', 'stroke-linecap', 'stroke-miterlimit',
  'stroke-dasharray', 'stroke-opacity', 'offset', 'stop-color', 'stop-opacity', 'gradientUnits', 'gradientTransform', 'spreadMethod',
  'fx', 'fy', 'xml:space',
]);

export interface IconMarkup {
  /** The drawing: the part of the file it covers. */
  viewBox: string;
  /** The file's own viewBox: the canvas of the icon set. Icons on one canvas are drawn at one scale. */
  frame: string;
  body: string;
}

/**
 * Converts the text of an SVG file. The ids inside get `prefix` in front, so two icons on one page cannot clash.
 * Throws an Error that says what is not allowed.
 */
export function convertIcon(svg: string, prefix: string): IconMarkup {
  const text = svg.replace(/<\?xml[^>]*\?>/, '').replace(/<!--[\s\S]*?-->/g, '').trim();
  const root = /^<svg\b([^>]*)>([\s\S]*)<\/svg>$/.exec(text);
  if (!root) throw new Error('is not an SVG file');
  const vb = /\sviewBox="([^"]*)"/.exec(root[1]);
  const numbers = vb ? vb[1].trim().split(/[\s,]+/).map(Number) : [];
  if (numbers.length !== 4 || !numbers.every(Number.isFinite) || numbers[2] <= 0 || numbers[3] <= 0) throw new Error('has no usable viewBox');
  // The editor's frame around the drawing is not part of it.
  let body = root[2].replace(/<rect\s+id="bounding-box"[^>]*\/>/, '');
  if (/<!|<\?/.test(body)) throw new Error('has a declaration or a CDATA section');
  for (const tag of body.matchAll(/<(\/?)([a-zA-Z:]+)([^>]*)>/g)) {
    if (!ELEMENTS.has(tag[2])) throw new Error(`uses the element <${tag[2]}>`);
    if (tag[1]) continue;
    const rest = tag[3].replace(/\s([a-zA-Z][a-zA-Z0-9:-]*)="([^"]*)"/g, (_, name: string, value: string) => {
      if (!ATTRIBUTES.has(name)) throw new Error(`uses the attribute ${name}`);
      if (/url\(\s*(?!#)|javascript:|expression\(/i.test(value)) throw new Error(`refers outside the icon in ${name}`);
      return '';
    });
    if (!/^\s*\/?\s*$/.test(rest)) throw new Error(`has an attribute that cannot be read: ${rest.trim()}`);
  }
  if (body.replace(/<[^>]*>/g, '').trim() !== '') throw new Error('has text');
  body = body
    .replace(/\sid="([^"]*)"/g, (_, id: string) => ` id="${prefix}-${id}"`)
    .replace(/url\(\s*#([^)\s]+)\s*\)/g, (_, id: string) => `url(#${prefix}-${id})`)
    .replace(/>\s+</g, '><')
    .trim();
  // Cropped to the drawing, so it can sit on its box; the file's own frame when it cannot be measured.
  // The frame is kept too: its size sets the scale, so a small instrument stays smaller than a large one.
  const box = drawingBox(body);
  const fmt = (v: number[]) => v.map((x) => +x.toFixed(3)).join(' ');
  return { viewBox: fmt(box ?? numbers), frame: fmt(numbers), body };
}

/** An affine transform [a, b, c, d, e, f], as in SVG's matrix(). */
type Matrix = [number, number, number, number, number, number];
const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

const multiply = (m: Matrix, n: Matrix): Matrix => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
];

/** The transform attribute as one matrix; null for a kind the measuring does not know. */
function parseTransform(value: string | undefined): Matrix | null {
  let m = IDENTITY;
  if (!value) return m;
  for (const part of value.matchAll(/([a-zA-Z]+)\(([^)]*)\)/g)) {
    const n = part[2].trim().split(/[\s,]+/).map(Number);
    if (part[1] === 'matrix' && n.length === 6) m = multiply(m, n as Matrix);
    else if (part[1] === 'translate' && (n.length === 1 || n.length === 2)) m = multiply(m, [1, 0, 0, 1, n[0], n[1] ?? 0]);
    else if (part[1] === 'scale' && (n.length === 1 || n.length === 2)) m = multiply(m, [n[0], 0, 0, n[1] ?? n[0], 0, 0]);
    else return null;
  }
  return value.replace(/[a-zA-Z]+\([^)]*\)/g, '').trim() ? null : m;
}

/**
 * The box [x, y, width, height] around what the icon draws, strokes included, in the coordinates of its viewBox.
 * It knows paths of absolute M, L, C and Z, rectangles and the transforms matrix, translate and scale: the shapes
 * the icon set uses. A curve counts by its control points, which can make the box a little larger than the curve.
 * Null when the icon has anything else.
 */
export function drawingBox(body: string): [number, number, number, number] | null {
  const stack: Matrix[] = [IDENTITY];
  let defs = 0;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const tag of body.matchAll(/<(\/?)([a-zA-Z:]+)([^>]*?)(\/?)>/g)) {
    const [, closing, name, attrText, selfClosing] = tag;
    if (closing) {
      if (name === 'g') stack.pop();
      if (name === 'defs') defs--;
      continue;
    }
    const attrs = Object.fromEntries([...attrText.matchAll(/\s([a-zA-Z][a-zA-Z0-9:-]*)="([^"]*)"/g)].map((a) => [a[1], a[2]]));
    const own = parseTransform(attrs.transform);
    if (!own) return null;
    const m = multiply(stack[stack.length - 1], own);
    if (name === 'defs' && !selfClosing) defs++;
    if (name === 'g' && !selfClosing) stack.push(m);
    if (defs > 0 || name === 'g' || name === 'defs') continue;
    let pts: number[];
    if (name === 'path') {
      const d = attrs.d ?? '';
      if (/[^MLCZ\d\s,.eE+-]/.test(d)) return null;
      pts = (d.match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g) ?? []).map(Number);
      if (pts.length % 2) return null;
    } else if (name === 'rect') {
      const [x, y, w, h] = ['x', 'y', 'width', 'height'].map((k) => Number(attrs[k] ?? 0));
      pts = [x, y, x + w, y, x, y + h, x + w, y + h];
    } else if (name === 'stop' || name === 'linearGradient' || name === 'radialGradient') {
      continue;
    } else {
      return null;
    }
    // Half the stroke reaches outside the shape.
    const stroked = attrs.stroke && attrs.stroke !== 'none';
    const pad = stroked ? (Number(attrs['stroke-width'] ?? 1) * Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]))) / 2 : 0;
    for (let i = 0; i < pts.length; i += 2) {
      const x = m[0] * pts[i] + m[2] * pts[i + 1] + m[4];
      const y = m[1] * pts[i] + m[3] * pts[i + 1] + m[5];
      x0 = Math.min(x0, x - pad);
      y0 = Math.min(y0, y - pad);
      x1 = Math.max(x1, x + pad);
      y1 = Math.max(y1, y + pad);
    }
  }
  if (!(x1 > x0 && y1 > y0)) return null;
  return [x0, y0, x1 - x0, y1 - y0];
}
