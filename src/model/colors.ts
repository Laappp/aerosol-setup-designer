import type { Project } from './types';

const HEX = /^#[0-9a-f]{6}$/i;

/** The color a fill of this opacity shows over white, as lowercase #rrggbb. Null when the color is not #rrggbb. */
export function overWhite(color: string, opacity = 1): string | null {
  if (!HEX.test(color)) return null;
  const a = Math.min(1, Math.max(0, opacity));
  const channel = (i: number) => {
    const v = parseInt(color.slice(i, i + 2), 16);
    return Math.round(255 - (255 - v) * a).toString(16).padStart(2, '0');
  };
  return `#${channel(1)}${channel(3)}${channel(5)}`;
}

/** A background on the drawing. key is the color it shows over white; the color legend names backgrounds by it. */
export interface Swatch {
  key: string;
  fill: string;
  opacity: number;
}

/** Backgrounds used on the drawing, each look once, in the order they first appear: of components, then of text boxes. White is left out. */
export function swatchesInUse(project: Project): Swatch[] {
  const out: Swatch[] = [];
  const add = (fill: string | undefined, opacity: number | undefined) => {
    if (!fill) return;
    const key = overWhite(fill, opacity ?? 1);
    if (key && key !== '#ffffff' && !out.some((s) => s.key === key)) out.push({ key, fill: fill.toLowerCase(), opacity: opacity ?? 1 });
  };
  for (const c of project.components) add(c.fill, c.opacity);
  for (const n of project.notes ?? []) add(n.box?.fill, n.box?.opacity);
  return out;
}

/** Rows of the color legend: the backgrounds in use that have a name. */
export function colorLegend(project: Project): { key: string; name: string }[] {
  const names = project.colorNames ?? {};
  return swatchesInUse(project)
    .filter((s) => names[s.key]?.trim())
    .map((s) => ({ key: s.key, name: names[s.key].trim() }));
}

/**
 * Keeps a legend name with its boxes when they change color: when one named color went out of use
 * and one color without a name came into use, the name moves to the new color.
 */
export function carryColorNames(before: Project, after: Project): Project {
  const names = after.colorNames;
  if (!names || before.components === after.components && before.notes === after.notes) return after;
  const was = new Set(swatchesInUse(before).map((s) => s.key));
  const now = new Set(swatchesInUse(after).map((s) => s.key));
  const gone = [...was].filter((k) => !now.has(k) && names[k]?.trim());
  const added = [...now].filter((k) => !was.has(k) && !names[k]?.trim());
  if (gone.length !== 1 || added.length !== 1) return after;
  const { [gone[0]]: name, ...rest } = names;
  return { ...after, colorNames: { ...rest, [added[0]]: name } };
}
