import type { ComponentInstance, ComponentType } from '../model/types';
import { GRID, boxSize } from '../model/geometry';

/** An instrument icon from icons.js: the markup inside an SVG, drawn in its viewBox. */
export interface Icon {
  name: string;
  viewBox: string;
  body: string;
}

/** Height of an icon on the drawing, by its size (see ComponentInstance.iconSize). It sits on the middle of the top edge of its box, its bottom ICON_IN inside the box. */
export const ICON_HEIGHTS = { S: 32, M: 44, L: 56 } as const;
export type IconSize = keyof typeof ICON_HEIGHTS;
export const ICON_H = ICON_HEIGHTS.L;
export const ICON_IN = 18;

/** The size a component's icon is drawn at; large unless the user chose another. */
export const iconSizeOf = (c: Pick<ComponentInstance, 'iconSize'>): IconSize => (c.iconSize === 'S' || c.iconSize === 'M' ? c.iconSize : 'L');
/** How much taller a box with an icon is, so its text clears the icon; 20 keeps the edges on the grid. */
export const ICON_ROOM = 20;
/** Space between an icon and a port moved out from under it. */
const PORT_GAP = 10;

const isIcon = (v: unknown): v is Icon =>
  !!v && typeof v === 'object' && ['name', 'viewBox', 'body'].every((k) => typeof (v as Record<string, unknown>)[k] === 'string');

/** Reads the icons that icons.js sets; anything else is left out. */
export function readIcons(raw: unknown): Map<string, Icon> {
  if (!raw || typeof raw !== 'object') return new Map();
  return new Map(Object.entries(raw).filter((e): e is [string, Icon] => isIcon(e[1])));
}

/** The icons icons.js holds; empty when the file is missing. */
export const ICONS: ReadonlyMap<string, Icon> = readIcons((globalThis as { SETUP_ICONS?: unknown }).SETUP_ICONS);

/** Reads the matches that icons.js sets, component id to icon id; anything else is left out. */
export function readMatches(raw: unknown): Map<string, string> {
  if (!raw || typeof raw !== 'object') return new Map();
  return new Map(Object.entries(raw).filter((e): e is [string, string] => typeof e[1] === 'string' && e[1] !== ''));
}

/** Which component shows which icon, from setup_designer_ids in the icon project's icons.json; empty without icons.js. */
export const ICON_MATCHES: ReadonlyMap<string, string> = readMatches((globalThis as { SETUP_ICON_MATCHES?: unknown }).SETUP_ICON_MATCHES);

/**
 * The type with the icon icons.js matches to its id, when icons.js has that icon.
 * Without a match it keeps the icon its entry names (components.js or builtin.ts), as a fallback.
 */
export function withMatchedIcon<T extends { id: string; icon?: string }>(type: T, matches: ReadonlyMap<string, string> = ICON_MATCHES, icons: ReadonlyMap<string, unknown> = ICONS): T {
  const icon = matches.get(type.id);
  return icon && icons.has(icon) ? { ...type, icon } : type;
}

/** Id of the icon a component shows: its own choice ('' = none), else the one of its type. Only boxes have icons. */
export function iconId(c: Pick<ComponentInstance, 'icon'>, type: ComponentType): string {
  if (type.shape !== 'box') return '';
  return c.icon ?? type.icon ?? '';
}

/** The icon drawn on a component, if any. */
export function iconOf(c: Pick<ComponentInstance, 'icon'>, type: ComponentType, icons: ReadonlyMap<string, Icon> = ICONS): Icon | undefined {
  const id = iconId(c, type);
  return id ? icons.get(id) : undefined;
}

/**
 * Drawn size of an icon on a box of width w: `height` tall, but narrower than the box by 10 px on each side,
 * so a wide icon is drawn smaller. Its bottom stays ICON_IN inside the box.
 */
export function iconBox(icon: Icon, w: number, height: number = ICON_H): { w: number; h: number } {
  const [, , vw, vh] = icon.viewBox.split(' ').map(Number);
  const h = Math.min(height, ((w - 20) * vh) / vw);
  return { w: (h * vw) / vh, h };
}

/**
 * The component as the drawing places it. A box with a shown icon is ICON_ROOM taller, unless the user set its height,
 * and `clearTop` tells portGeom how far from the middle a port on the top edge must be to stay clear of the icon.
 * Ports, tubes and outlines are worked out from this; it is never saved.
 */
export function withIconRoom<C extends ComponentInstance>(c: C, type: ComponentType, shown: boolean, icons: ReadonlyMap<string, Icon> = ICONS): C & { clearTop?: number } {
  const icon = shown ? iconOf(c, type, icons) : undefined;
  if (!icon) return c;
  const placed = c.h === undefined ? { ...c, h: type.height + ICON_ROOM } : c;
  const { w } = boxSize(placed, type);
  const clearTop = Math.min(Math.ceil((iconBox(icon, w, ICON_HEIGHTS[iconSizeOf(c)]).w / 2 + PORT_GAP) / GRID) * GRID, w / 2 - GRID);
  return { ...placed, clearTop };
}
