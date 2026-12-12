import type { ComponentType } from '../model/types';
import { BUILTIN_TYPES } from './builtin';
import { readCatalog, type CatalogEntry } from './catalog';

/**
 * "My components": components the user made or imported. They are kept in the browser, so each user has their own,
 * also on a website, where components.js cannot be changed. The entries have the same form as in components.js.
 */
export const MINE_KEY = 'aerosol-setup-designer:my-components';

/** Name of the file the list is exported to. */
export const MINE_FILE = 'my-components.json';

const BUILTIN_IDS = BUILTIN_TYPES.map((t) => t.id);

/** The entries kept in the browser; an empty list when there are none or they cannot be read. */
export function readMine(): CatalogEntry[] {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(MINE_KEY) ?? '[]');
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

/** false when the browser does not keep them: its storage is switched off or full. */
export function writeMine(entries: CatalogEntry[]): boolean {
  try {
    localStorage.setItem(MINE_KEY, JSON.stringify(entries));
    return true;
  } catch {
    return false;
  }
}

/** The component types of the entries. One that cannot be used is left out here but stays in the browser. */
export const mineTypes = (entries: CatalogEntry[]): ComponentType[] => readCatalog(entries, BUILTIN_IDS).types.map((t) => ({ ...t, custom: true }));

/** The text of an exported file: one entry per line, so it is easy to edit by hand. */
export const mineText = (entries: CatalogEntry[]): string => `[\n${entries.map((e) => `  ${JSON.stringify(e)}`).join(',\n')}\n]\n`;

export interface MineImport {
  entries: CatalogEntry[];
  added: number;
  replaced: number;
  /** What was wrong with the entries that were left out. */
  errors: string[];
}

/** Adds the entries of an exported file to the list. An entry with an id that is in the list replaces that one. null when the text is not such a file. */
export function mergeMine(current: CatalogEntry[], text: string): MineImport | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!Array.isArray(raw)) return null;
  // A hidden entry would be in the list with no way to see or remove it.
  const shown = raw.map((e: CatalogEntry) => (e && typeof e === 'object' ? { ...e, hidden: undefined } : e));
  const { used, errors } = readCatalog(shown, BUILTIN_IDS, 'Import');
  const incoming = new Map(used.map((e) => [e.id, e]));
  const kept = current.map((e) => incoming.get(e.id) ?? e);
  const known = new Set(current.map((e) => e.id));
  const fresh = used.filter((e) => !known.has(e.id));
  return { entries: [...kept, ...fresh], added: fresh.length, replaced: used.length - fresh.length, errors };
}
