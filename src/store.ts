import { create } from 'zustand';
import { endOn, isLoose, type ComponentInstance, type ComponentType, type Note, type PortRef, type Project, type Rotation, type Tube, type TubeEnd } from './model/types';
import { BUILTIN_TYPES, CORE_TYPES, emptyProject, typeMap } from './library/builtin';
import { snap } from './model/geometry';
import { carryColorNames } from './model/colors';
import { exampleProject } from './library/example';
import type { CatalogEntry } from './library/catalog';
import { mergeMine, mineTypes, readMine, writeMine, type MineImport } from './library/mine';

export type Selection = { kind: 'component' | 'tube' | 'note'; id: string } | null;
export type ThemeName = 'working' | 'publication';

const HISTORY_LIMIT = 100;

const uid = () => Math.random().toString(36).slice(2, 10);

/** The file a setup was opened from or saved to. The handle is null where the browser cannot write to files. */
export interface SetupFile {
  name: string;
  handle: FileSystemFileHandle | null;
}

const BUILTIN_IDS = new Set(BUILTIN_TYPES.map((t) => t.id));

/**
 * The setup as it is written to a file. It carries the definition of every component it uses that
 * is not a basic part, so it opens with an older components.js, or with none.
 */
export function projectForFile(project: Project, core: ReadonlySet<string> = new Set(CORE_TYPES.map((t) => t.id))): Project {
  const types = typeMap(project);
  const used = new Set(project.components.map((c) => c.typeId));
  const keep = new Map<string, ComponentType>();
  for (const t of project.customTypes) if (t.custom) keep.set(t.id, t);
  for (const id of used) {
    const t = types.get(id);
    if (t && !core.has(id)) keep.set(id, t);
  }
  return { ...project, customTypes: [...keep.values()] };
}

/**
 * Validates a parsed project file. Returns null when the shape is wrong.
 * A component definition saved in the file is dropped when the app has that component itself.
 */
export function parseProject(data: unknown, builtin: ReadonlySet<string> = BUILTIN_IDS): Project | null {
  if (!data || typeof data !== 'object') return null;
  const p = data as Partial<Project>;
  const version = p.version as number;
  if ((version !== 1 && version !== 2) || !Array.isArray(p.components) || !Array.isArray(p.tubes) || !Array.isArray(p.materials)) return null;
  // Version 1 stored tube length in m; it is cm now.
  const tubes = version === 1 ? p.tubes.map((t) => (typeof t.length === 'number' ? { ...t, length: +(t.length * 100).toPrecision(12) } : t)) : p.tubes;
  return syncDiluterKind({
    version: 2,
    components: p.components,
    tubes,
    materials: p.materials,
    customTypes: Array.isArray(p.customTypes) ? p.customTypes.filter((t) => t && typeof t.id === 'string' && !builtin.has(t.id)) : [],
    nextTube: typeof p.nextTube === 'number' ? p.nextTube : p.tubes.length + 1,
    ...(p.curved === true ? { curved: true } : {}),
    ...(Array.isArray(p.notes) ? { notes: p.notes } : {}),
    ...(p.legend && typeof p.legend.x === 'number' && typeof p.legend.y === 'number' ? { legend: { x: p.legend.x, y: p.legend.y } } : {}),
    ...(p.colorNames && typeof p.colorNames === 'object' ? { colorNames: Object.fromEntries(Object.entries(p.colorNames).filter(([, v]) => typeof v === 'string')) } : {}),
    ...(typeof p.colorTitle === 'string' && p.colorTitle ? { colorTitle: p.colorTitle } : {}),
    ...(p.colorLegend && typeof p.colorLegend.x === 'number' && typeof p.colorLegend.y === 'number' ? { colorLegend: { x: p.colorLegend.x, y: p.colorLegend.y } } : {}),
    ...(Array.isArray(p.hide) ? { hide: p.hide.filter((k) => typeof k === 'string') } : {}),
    ...(Array.isArray(p.lossSizes) ? { lossSizes: p.lossSizes.filter((d) => typeof d === 'number' && d > 0) } : {}),
    ...(p.units && typeof p.units === 'object' ? { units: p.units } : {}),
  });
}

/** Parameters that say what kind of diluter a type is. Only the generic diluter lets the user choose its mode. */
const DILUTER_KIND = ['mode', 'needsAir', 'bridge'];

/**
 * A component keeps a copy of its type's parameters from when it was placed. The kind of a premade diluter
 * must follow its type, so a diluter placed before its entry in components.js was changed works like a new one.
 */
export function syncDiluterKind(project: Project): Project {
  const types = typeMap(project);
  let changed = false;
  const components = project.components.map((c) => {
    const type = types.get(c.typeId);
    if (!type || type.behavior !== 'diluter' || type.id === 'diluter') return c;
    if (DILUTER_KIND.every((k) => c.params[k] === type.params[k])) return c;
    changed = true;
    const params = Object.fromEntries(Object.entries(c.params).filter(([k]) => !DILUTER_KIND.includes(k)));
    for (const k of DILUTER_KIND) if (type.params[k] !== undefined) params[k] = type.params[k];
    return { ...c, params };
  });
  return changed ? { ...project, components } : project;
}

/** Names the tubes T1, T2, ... in their order, so removing one closes the gap. */
export function renumberTubes(project: Project): Project {
  const ok = project.nextTube === project.tubes.length + 1 && project.tubes.every((t, i) => t.name === `T${i + 1}`);
  if (ok) return project;
  return { ...project, tubes: project.tubes.map((t, i) => (t.name === `T${i + 1}` ? t : { ...t, name: `T${i + 1}` })), nextTube: project.tubes.length + 1 };
}

const urlParams = () => new URLSearchParams(typeof location === 'undefined' ? '' : location.search);

/** The app starts with an empty setup; App offers to restore unsaved work it finds in the browser. Opening it with ?example shows the demo setup. */
function initialProject(): Project {
  return renumberTubes(urlParams().has('example') ? exampleProject() : emptyProject());
}

interface UpdateOptions {
  /** false = do not add an undo step (used while dragging). */
  record?: boolean;
  /** Edits with the same key within one second share one undo step. */
  key?: string;
}

interface State {
  project: Project;
  /** The setup as it was last saved or loaded. The setup has unsaved changes when `project` is another object. */
  saved: Project;
  /** null until the setup is saved to or opened from a file. */
  file: SetupFile | null;
  /** Write changes to the file a moment after they are made. Only works with a file handle. */
  autosave: boolean;
  selection: Selection;
  /** Ids of all selected components. With more than one, `selection` is null. */
  multi: string[];
  clipboard: { components: ComponentInstance[]; tubes: Tube<PortRef>[]; notes: Note[]; types: ComponentType[] } | null;
  /** Pastes since the last copy; each one lands a step further away. */
  pasteCount: number;
  theme: ThemeName;
  view: { x: number; y: number; k: number };
  past: Project[];
  future: Project[];
  /** Material, diameter and units of the tube edited last; a new tube takes them. */
  lastTube: { materialId: string; diameter: number; units?: Record<string, string> };
  lastEdit: { key: string; t: number };
  /** Incremented to ask the canvas to fit the whole drawing in view. */
  fitRequest: number;
  requestFit(): void;
  /** True while "Add text" waits for a click on the canvas that says where the text goes. */
  placingNote: boolean;
  setPlacingNote(on: boolean): void;
  /** The part of "How the results are calculated" that is open: a heading id, '' for the start; null = closed. */
  methods: string | null;
  showMethods(section: string | null): void;

  update(fn: (p: Project) => Project, opts?: UpdateOptions): void;
  checkpoint(): void;
  undo(): void;
  redo(): void;
  select(sel: Selection): void;
  setMulti(ids: string[]): void;
  toggleMulti(id: string): void;
  selectAll(): void;
  copy(): void;
  paste(): void;
  addNote(x: number, y: number): void;
  patchNote(id: string, patch: Partial<Note>, key?: string): void;
  setTheme(theme: ThemeName): void;
  setView(view: State['view']): void;
  /** Replaces the setup. The undo history is cleared, so an undo cannot put an earlier setup into the new file. */
  load(project: Project, file?: SetupFile | null): void;
  /** Puts back a setup that was never saved: it shows as having unsaved changes. */
  restore(project: Project): void;
  /** Records that `project` is now in a file; `file` is given when it went to a new one. */
  markSaved(project: Project, file?: SetupFile): void;
  setAutosave(on: boolean): void;

  addComponent(typeId: string, x: number, y: number): void;
  patchComponent(id: string, patch: Partial<ComponentInstance>, key?: string): void;
  /** null removes the parameter. */
  setParam(id: string, param: string, value: number | boolean | string | null): void;
  /** Sets a number parameter, stored in the first unit of its quantity, and the unit the user chose for it. null removes the value. */
  setParamUnit(id: string, param: string, value: number | null, unit: string): void;
  rotateSelected(): void;
  /** Mirrors the selected component, so its side ports change sides. */
  flipSelected(): void;
  deleteSelected(): void;
  addTube(from: PortRef, to: PortRef): void;
  /** Puts one end of a tube on a port, or loose on the canvas. record false = no undo step (used while dragging). */
  setTubeEnd(id: string, side: 'from' | 'to', end: TubeEnd, record?: boolean): void;
  patchTube(id: string, patch: Partial<Tube>, key?: string): void;
  addCustomType(type: ComponentType): void;
  removeCustomType(id: string): void;

  /** "My components": kept in this browser and offered in every setup. A setup gets its own copy of the ones placed in it. */
  mine: { entries: CatalogEntry[]; types: ComponentType[] };
  /** Reads them again, after another tab changed them. */
  refreshMine(): void;
  /** false when the browser cannot keep it. */
  addMine(entry: CatalogEntry): boolean;
  removeMine(id: string): void;
  /** Adds the components of an exported file. null when the text is not such a file, 'full' when the browser cannot keep them. */
  importMine(text: string): MineImport | 'full' | null;
}

/** A tube on a vacuum or compressed air port, or on a utility part, is a utility line. */
function utilityPort(project: Project, ref: PortRef): boolean {
  const c = project.components.find((q) => q.id === ref.component);
  const aux = c && typeMap(project).get(c.typeId)?.ports.find((q) => q.id === ref.port)?.aux;
  return c?.utility === true || aux === 'vacuum' || aux === 'air';
}

const firstProject = initialProject();

const withTypes = (entries: CatalogEntry[]) => ({ entries, types: mineTypes(entries) });

export const useStore = create<State>((set, get) => ({
  project: firstProject,
  saved: firstProject,
  file: null,
  autosave: false,
  selection: null,
  multi: [],
  clipboard: null,
  pasteCount: 0,
  theme: urlParams().get('theme') === 'publication' ? 'publication' : 'working',
  view: { x: 0, y: 0, k: 1 },
  past: [],
  future: [],
  lastTube: { materialId: 'ss', diameter: 4 },
  lastEdit: { key: '', t: 0 },
  fitRequest: 0,
  requestFit: () => set((s) => ({ fitRequest: s.fitRequest + 1 })),
  placingNote: false,
  setPlacingNote: (placingNote) => set({ placingNote }),
  methods: null,
  showMethods: (methods) => set({ methods }),

  update(fn, opts) {
    const s = get();
    const record = opts?.record !== false;
    let { past, lastEdit } = s;
    if (record) {
      const now = Date.now();
      const merge = !!opts?.key && opts.key === lastEdit.key && now - lastEdit.t < 1000;
      if (!merge) past = [...past, s.project].slice(-HISTORY_LIMIT);
      lastEdit = { key: opts?.key ?? '', t: now };
    }
    set({ project: renumberTubes(carryColorNames(s.project, fn(s.project))), past, future: record ? [] : s.future, lastEdit });
  },
  checkpoint() {
    set((s) => ({ past: [...s.past, s.project].slice(-HISTORY_LIMIT), future: [], lastEdit: { key: '', t: 0 } }));
  },
  undo() {
    const s = get();
    if (!s.past.length) return;
    set({ project: s.past[s.past.length - 1], past: s.past.slice(0, -1), future: [s.project, ...s.future], selection: null, multi: [], lastEdit: { key: '', t: 0 } });
  },
  redo() {
    const s = get();
    if (!s.future.length) return;
    set({ project: s.future[0], past: [...s.past, s.project], future: s.future.slice(1), selection: null, multi: [], lastEdit: { key: '', t: 0 } });
  },
  select: (selection) => set({ selection, multi: selection && selection.kind !== 'tube' ? [selection.id] : [] }),
  setMulti: (ids) => {
    const isNote = ids.length === 1 && (get().project.notes ?? []).some((n) => n.id === ids[0]);
    set({ multi: ids, selection: ids.length === 1 ? { kind: isNote ? 'note' : 'component', id: ids[0] } : null });
  },
  toggleMulti(id) {
    const m = get().multi;
    get().setMulti(m.includes(id) ? m.filter((x) => x !== id) : [...m, id]);
  },
  selectAll: () => get().setMulti([...get().project.components, ...(get().project.notes ?? [])].map((c) => c.id)),
  copy() {
    const s = get();
    const ids = new Set(s.multi);
    if (!ids.size) return;
    set({
      clipboard: {
        notes: (s.project.notes ?? []).filter((n) => ids.has(n.id)),
        components: s.project.components.filter((c) => ids.has(c.id)),
        // Only tubes between two copied components or text boxes come along.
        tubes: s.project.tubes.filter((t): t is Tube<PortRef> => ids.has(endOn(t.from)) && ids.has(endOn(t.to))),
        // Their definitions, for a paste into another setup.
        types: s.project.customTypes.filter((t) => s.project.components.some((c) => ids.has(c.id) && c.typeId === t.id)),
      },
      pasteCount: 0,
    });
  },
  paste() {
    const s = get();
    const clip = s.clipboard;
    if (!clip) return;
    const n = s.pasteCount + 1;
    const off = 40 * n;
    const ids = new Map([...clip.components, ...clip.notes].map((c) => [c.id, uid()]));
    const components = clip.components.map((c) => ({ ...c, id: ids.get(c.id)!, x: c.x + off, y: c.y + off }));
    let next = s.project.nextTube;
    const tubes = clip.tubes.map((t) => ({
      ...t,
      id: uid(),
      name: `T${next++}`,
      from: { ...t.from, component: ids.get(t.from.component)! },
      to: { ...t.to, component: ids.get(t.to.component)! },
      waypoints: t.waypoints.map((w) => ({ x: w.x + off, y: w.y + off })),
    }));
    const notes = clip.notes.map((note) => ({ ...note, id: ids.get(note.id)!, x: note.x + off, y: note.y + off }));
    const known = typeMap(s.project);
    s.update((p) => ({
      ...p, customTypes: [...p.customTypes, ...clip.types.filter((t) => !known.has(t.id))], components: [...p.components, ...components], tubes: [...p.tubes, ...tubes], nextTube: next,
      ...(notes.length ? { notes: [...(p.notes ?? []), ...notes] } : {}),
    }));
    get().setMulti([...components, ...notes].map((c) => c.id));
    set({ pasteCount: n });
  },
  addNote(x, y) {
    const note: Note = { id: uid(), x: snap(x), y: snap(y), text: 'Text', size: 12 };
    get().update((p) => ({ ...p, notes: [...(p.notes ?? []), note] }));
    set({ selection: { kind: 'note', id: note.id }, multi: [], placingNote: false });
  },
  patchNote(id, patch, key) {
    get().update((p) => ({ ...p, notes: (p.notes ?? []).map((n) => (n.id === id ? { ...n, ...patch } : n)) }), { key });
  },
  setTheme: (theme) => set({ theme }),
  setView: (view) => set({ view }),
  load(project, file = null) {
    const next = syncDiluterKind(renumberTubes(project));
    set((s) => ({
      project: next, saved: next, file, autosave: false, past: [], future: [], lastEdit: { key: '', t: 0 },
      selection: null, multi: [], fitRequest: s.fitRequest + 1,
    }));
  },
  restore(project) {
    get().load(project);
    set({ saved: emptyProject() });
  },
  markSaved: (project, file) => set(file ? { saved: project, file } : { saved: project }),
  setAutosave: (autosave) => set({ autosave }),

  addComponent(typeId, x, y) {
    const s = get();
    const same = s.project.components.filter((c) => c.typeId === typeId).length;
    // One of "My components" is copied into the setup. A setup that uses it already keeps the definition it has.
    const mine = same === 0 ? s.mine.types.find((t) => t.id === typeId) : undefined;
    const type = mine ?? typeMap(s.project).get(typeId);
    if (!type) return;
    const comp: ComponentInstance = {
      id: uid(),
      typeId,
      x: snap(x),
      y: snap(y),
      rotation: 0,
      label: same === 0 ? type.name : `${type.name} ${same + 1}`,
      params: { ...type.params },
    };
    s.update((p) => ({
      ...p,
      components: [...p.components, comp],
      ...(mine ? { customTypes: [...p.customTypes.filter((t) => t.id !== mine.id), mine] } : {}),
    }));
    set({ selection: { kind: 'component', id: comp.id }, multi: [comp.id] });
  },
  patchComponent(id, patch, key) {
    get().update((p) => ({ ...p, components: p.components.map((c) => (c.id === id ? { ...c, ...patch } : c)) }), { key });
  },
  setParam(id, param, value) {
    get().update(
      (p) => ({
        ...p,
        components: p.components.map((c) => {
          if (c.id !== id) return c;
          const { [param]: _old, ...rest } = c.params;
          return { ...c, params: value === null ? rest : { ...rest, [param]: value } };
        }),
      }),
      { key: `param:${id}:${param}` },
    );
  },
  setParamUnit(id, param, value, unit) {
    get().update(
      (p) => ({
        ...p,
        components: p.components.map((c) => {
          if (c.id !== id) return c;
          const { [param]: _old, ...rest } = c.params;
          return { ...c, params: value === null ? rest : { ...rest, [param]: value }, units: { ...c.units, [param]: unit } };
        }),
      }),
      { key: `param:${id}:${param}` },
    );
  },
  rotateSelected() {
    const s = get();
    if (s.selection?.kind !== 'component') return;
    const id = s.selection.id;
    s.update((p) => ({
      ...p,
      components: p.components.map((c) => (c.id === id ? { ...c, rotation: ((c.rotation + 90) % 360) as Rotation } : c)),
    }));
  },
  flipSelected() {
    const s = get();
    if (s.selection?.kind !== 'component') return;
    const id = s.selection.id;
    s.update((p) => ({ ...p, components: p.components.map((c) => (c.id === id ? { ...c, flip: c.flip ? undefined : true } : c)) }));
  },
  deleteSelected() {
    const s = get();
    const sel = s.selection;
    const ids = new Set(s.multi);
    if (sel?.kind === 'tube') {
      s.update((p) => ({ ...p, tubes: p.tubes.filter((t) => t.id !== sel.id) }));
    } else if (ids.size) {
      // Tubes on a deleted component or text box go with it.
      s.update((p) => ({
        ...p,
        components: p.components.filter((c) => !ids.has(c.id)),
        ...(p.notes ? { notes: p.notes.filter((n) => !ids.has(n.id)) } : {}),
        tubes: p.tubes.filter((t) => !ids.has(endOn(t.from)) && !ids.has(endOn(t.to))),
      }));
    } else {
      return;
    }
    set({ selection: null, multi: [] });
  },
  addTube(from, to) {
    const s = get();
    const utility = utilityPort(s.project, from) || utilityPort(s.project, to);
    const tube: Tube = {
      id: uid(),
      name: `T${s.project.nextTube}`,
      from,
      to,
      materialId: s.project.materials.some((m) => m.id === s.lastTube.materialId) ? s.lastTube.materialId : s.project.materials[0].id,
      diameter: s.lastTube.diameter,
      ...(s.lastTube.units ? { units: s.lastTube.units } : {}),
      length: null,
      waypoints: [],
      ...(utility ? { utility: true } : {}),
    };
    s.update((p) => ({ ...p, tubes: [...p.tubes, tube], nextTube: p.nextTube + 1 }));
    set({ selection: { kind: 'tube', id: tube.id }, multi: [] });
  },
  setTubeEnd(id, side, end, record = true) {
    const s = get();
    // A tube that gets an end on a vacuum or compressed air port becomes a utility line; one that leaves such a port stays one.
    const utility = !isLoose(end) && utilityPort(s.project, end);
    s.update(
      (p) => ({ ...p, tubes: p.tubes.map((t) => (t.id === id ? { ...t, [side]: end, ...(utility ? { utility: true } : {}) } : t)) }),
      { record },
    );
  },
  patchTube(id, patch, key) {
    const s = get();
    s.update((p) => ({ ...p, tubes: p.tubes.map((t) => (t.id === id ? { ...t, ...patch } : t)) }), { key });
    const t = get().project.tubes.find((tb) => tb.id === id);
    if (t && (patch.materialId !== undefined || patch.diameter !== undefined || patch.units !== undefined))
      set({ lastTube: { materialId: t.materialId, diameter: t.diameter, ...(t.units ? { units: t.units } : {}) } });
  },
  addCustomType(type) {
    get().update((p) => ({ ...p, customTypes: [...p.customTypes, type] }));
  },
  removeCustomType(id) {
    const s = get();
    if (s.project.components.some((c) => c.typeId === id)) return;
    s.update((p) => ({ ...p, customTypes: p.customTypes.filter((t) => t.id !== id) }));
  },

  // Each change starts from what the browser holds now, so it keeps what another tab added.
  mine: withTypes(readMine()),
  refreshMine: () => set({ mine: withTypes(readMine()) }),
  addMine(entry) {
    const entries = [...readMine(), entry];
    if (!writeMine(entries)) return false;
    set({ mine: withTypes(entries) });
    return true;
  },
  removeMine(id) {
    const entries = readMine().filter((e) => e?.id !== id);
    if (!writeMine(entries)) return;
    set({ mine: withTypes(entries) });
    // The copy in the setup goes too, unless the setup uses it.
    if (get().project.customTypes.some((t) => t.id === id)) get().removeCustomType(id);
  },
  importMine(text) {
    const result = mergeMine(readMine(), text);
    if (!result) return null;
    if (!writeMine(result.entries)) return 'full';
    set({ mine: withTypes(result.entries) });
    return result;
  },
}));

/** Every component that can be used in the setup. A component the setup has a copy of comes from the setup. */
export function allTypes(project: Project, mine: ComponentType[] = []): ComponentType[] {
  const own = new Set(project.customTypes.map((t) => t.id));
  return [...BUILTIN_TYPES, ...project.customTypes, ...mine.filter((t) => !own.has(t.id))];
}
export { uid };
