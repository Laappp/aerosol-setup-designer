import type { Project } from '../model/types';
import { parseProject, projectForFile, uid } from '../store';

/**
 * Copies of unsaved work in the browser, so it survives a reload or a crash of the page.
 * Every tab has a copy of its own: tabs share the browser's storage, and one must not remove the work of another.
 * A tab holds a lock with the name of its copy for as long as it is open. A copy without a lock was left behind.
 */
const BASE = 'aerosol-setup-designer:unsaved';
const OWN_KEY = `${BASE}:${uid()}`;

export interface Recovery {
  key: string;
  time: number;
  name: string | null;
  project: Project;
}

/** The name without an id is from a version of the app that kept one copy for all tabs. */
const isCopy = (key: string) => key === BASE || key.startsWith(`${BASE}:`);

function copyKeys(): string[] {
  try {
    return Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i) ?? '').filter(isCopy);
  } catch {
    return [];
  }
}

/** true when the browser holds unsaved work of any tab. */
export const hasCopies = (): boolean => copyKeys().length > 0;

function readCopy(key: string): Recovery | null {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? 'null') as { time?: unknown; name?: unknown; project?: unknown } | null;
    const project = data && parseProject(data.project);
    return project ? { key, time: Number(data.time) || 0, name: typeof data.name === 'string' ? data.name : null, project } : null;
  } catch {
    return null;
  }
}

export function removeCopy(key: string = OWN_KEY): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // nothing is kept
  }
}

/** Keeps a copy of this tab's work. Storage can be switched off or full; the app works without it. */
export function storeCopy(project: Project, name: string | null, time: number = Date.now()): void {
  try {
    localStorage.setItem(OWN_KEY, JSON.stringify({ time, name, project: projectForFile(project) }));
  } catch {
    // no copy is kept
  }
}

let holding = false;

/** Marks this tab as open until it is closed, reloaded or fails. */
export function holdTab(): void {
  if (holding || typeof navigator === 'undefined' || !navigator.locks) return;
  holding = true;
  navigator.locks.request(OWN_KEY, () => new Promise<never>(() => {})).catch(() => {
    holding = false;
  });
}

/** Names of the copies whose tab is still open; none when the browser cannot tell, so that no work is left out. */
async function openTabs(): Promise<Set<string | undefined>> {
  try {
    return new Set((await navigator.locks.query()).held?.map((lock) => lock.name));
  } catch {
    return new Set();
  }
}

/** Unsaved work of tabs that are no longer open, the newest first. */
export async function abandonedCopies(): Promise<Recovery[]> {
  const open = await openTabs();
  return copyKeys()
    .filter((key) => key !== OWN_KEY && !open.has(key))
    .map(readCopy)
    .filter((copy) => copy !== null)
    .sort((a, b) => b.time - a.time);
}
