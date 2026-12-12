const SVG_NS = 'http://www.w3.org/2000/svg';
const PADDING = 20;

export function download(name: string, data: Blob | string, type = 'text/plain') {
  const blob = typeof data === 'string' ? new Blob([data], { type }) : data;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Builds a standalone SVG of the drawing: editor-only elements removed,
 * pan/zoom reset, and the viewBox fitted to the content.
 */
export function buildSvg(canvas: SVGSVGElement): { text: string; width: number; height: number } | null {
  const clone = canvas.cloneNode(true) as SVGSVGElement;
  clone.querySelectorAll('[data-editor]').forEach((n) => n.remove());
  const world = clone.querySelector('#world') as SVGGElement | null;
  if (!world || !world.children.length) return null;
  world.removeAttribute('transform');
  world.removeAttribute('id');

  // getBBox needs the element in the document.
  clone.style.position = 'absolute';
  clone.style.visibility = 'hidden';
  document.body.appendChild(clone);
  const box = world.getBBox();
  clone.remove();
  if (box.width === 0 || box.height === 0) return null;

  const x = Math.floor(box.x - PADDING);
  const y = Math.floor(box.y - PADDING);
  const width = Math.ceil(box.width + 2 * PADDING);
  const height = Math.ceil(box.height + 2 * PADDING);

  clone.removeAttribute('class');
  clone.removeAttribute('style');
  clone.setAttribute('xmlns', SVG_NS);
  clone.setAttribute('viewBox', `${x} ${y} ${width} ${height}`);
  clone.setAttribute('width', String(width));
  clone.setAttribute('height', String(height));
  clone.querySelectorAll('[style]').forEach((n) => n.removeAttribute('style'));

  const bg = document.createElementNS(SVG_NS, 'rect');
  bg.setAttribute('x', String(x));
  bg.setAttribute('y', String(y));
  bg.setAttribute('width', String(width));
  bg.setAttribute('height', String(height));
  bg.setAttribute('fill', '#ffffff');
  clone.insertBefore(bg, clone.firstChild);

  const text = '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(clone);
  return { text, width, height };
}

export function exportSvg(canvas: SVGSVGElement, name = 'setup.svg'): boolean {
  const svg = buildSvg(canvas);
  if (!svg) return false;
  download(name, svg.text, 'image/svg+xml');
  return true;
}

export async function exportPng(canvas: SVGSVGElement, name = 'setup.png', scale = 3): Promise<boolean> {
  const svg = buildSvg(canvas);
  if (!svg) return false;
  const url = URL.createObjectURL(new Blob([svg.text], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Could not render the drawing'));
      img.src = url;
    });
    const c = document.createElement('canvas');
    c.width = svg.width * scale;
    c.height = svg.height * scale;
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob | null>((resolve) => c.toBlob(resolve, 'image/png'));
    if (!blob) return false;
    download(name, blob);
    return true;
  } finally {
    URL.revokeObjectURL(url);
  }
}
