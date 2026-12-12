import { useEffect, useMemo, useRef, useState } from 'react';
import { CATALOG_ERRORS, emptyProject } from './library/builtin';
import { exampleProject } from './library/example';
import { instrumentsCsv, tubesCsv } from './io/csv';
import { download, exportPng, exportSvg } from './io/export';
import { canWriteFiles, mayWrite, pickOpen, pickSave, writeFile } from './io/file';
import { abandonedCopies, hasCopies, holdTab, removeCopy, storeCopy, type Recovery } from './io/recovery';
import { MINE_KEY } from './library/mine';
import type { Project } from './model/types';
import { solve } from './solver/solve';
import { parseProject, projectForFile, useStore, type SetupFile, type ThemeName } from './store';
import { Canvas, NOTE_DRAG } from './ui/Canvas';
import { AboutDialog } from './ui/AboutDialog';
import { CustomTypeDialog } from './ui/CustomTypeDialog';
import { DisplayOptions, Inspector } from './ui/Inspector';
import { Palette } from './ui/Palette';
import { TubeTable } from './ui/TubeTable';
import { Tour } from './ui/Tour';
import { MethodsDialog } from './ui/MethodsDialog';

/** Autosave writes this long after the last change, in ms. */
const AUTOSAVE_DELAY = 2000;
/** Time between reminders of unsaved changes, in ms. */
const REMINDER_INTERVAL = 5 * 60 * 1000;

const fileText = (project: Project) => JSON.stringify(projectForFile(project), null, 2);

/** The copy of unsaved work in the browser is written this long after the last change, in ms. */
const RECOVERY_DELAY = 1000;
/** Unsaved work is looked for once more this long after the start, in ms: after a reload the browser can take a moment to see that the old page is gone. */
const RECOVERY_RECHECK = 1500;
/** At most this many offers to restore unsaved work show at a time. */
const RECOVERY_SHOWN = 3;

/** Set once the guided tour has been closed, so it opens by itself only on the first visit. */
const GUIDE_KEY = 'aerosol-setup-designer:guide-seen';

function guideSeen(): boolean {
  try {
    return localStorage.getItem(GUIDE_KEY) !== null;
  } catch {
    // Without storage the guide would open on every visit; it opens from its button instead.
    return true;
  }
}

function markGuideSeen() {
  try {
    localStorage.setItem(GUIDE_KEY, '1');
  } catch {
    // nothing is kept
  }
}

export function App() {
  const project = useStore((s) => s.project);
  const saved = useStore((s) => s.saved);
  const file = useStore((s) => s.file);
  const autosave = useStore((s) => s.autosave);
  const unsaved = project !== saved;
  const autosaving = autosave && !!file?.handle;
  const theme = useStore((s) => s.theme);
  const canUndo = useStore((s) => s.past.length > 0);
  const canRedo = useStore((s) => s.future.length > 0);
  const sol = useMemo(() => solve(project), [project]);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [customOpen, setCustomOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [tableOpen, setTableOpen] = useState(true);
  const [tableHeight, setTableHeight] = useState(230);
  const [message, setMessage] = useState<string | null>(null);
  const [reminder, setReminder] = useState(false);
  const [catalogErrors, setCatalogErrors] = useState(CATALOG_ERRORS);
  const writing = useRef(false);
  const [recoveries, setRecoveries] = useState<Recovery[]>([]);
  // The guide opens by itself on the first visit. Work left from an earlier visit means the app is not new to this user.
  const [tourOpen, setTourOpen] = useState(() => !hasCopies() && !guideSeen());
  const [downloadNote, setDownloadNote] = useState(false);
  const [displayOpen, setDisplayOpen] = useState(false);
  const displayRef = useRef<HTMLSpanElement>(null);
  const placingNote = useStore((s) => s.placingNote);
  const methods = useStore((s) => s.methods);

  // Keep a copy of this tab's unsaved work in the browser.
  useEffect(() => {
    if (!unsaved) {
      removeCopy();
      return;
    }
    const timer = setTimeout(() => storeCopy(project, file?.name ?? null), RECOVERY_DELAY);
    return () => clearTimeout(timer);
  }, [project, unsaved, file]);

  // Offer the unsaved work of tabs that are gone. An offer stays until it is answered, here or in another tab.
  useEffect(() => {
    holdTab();
    const look = () => void abandonedCopies().then(setRecoveries);
    look();
    const timer = setTimeout(look, RECOVERY_RECHECK);
    const onStorage = (e: StorageEvent) => {
      if (e.newValue === null) setRecoveries((list) => list.filter((r) => e.key !== null && r.key !== e.key));
      if (e.key === null || e.key === MINE_KEY) useStore.getState().refreshMine();
    };
    window.addEventListener('storage', onStorage);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  /** Removes left unsaved work from the browser, after it was restored or discarded. */
  const dropRecovery = (key: string) => {
    removeCopy(key);
    setRecoveries((list) => list.filter((r) => r.key !== key));
  };

  const confirmDiscard = () => {
    const s = useStore.getState();
    return s.project === s.saved || window.confirm('This setup has unsaved changes. Discard them?');
  };

  /** Loads the text of a setup file. false when it is not one. */
  const loadSetup = (text: string, from: SetupFile) => {
    try {
      const parsed = parseProject(JSON.parse(text));
      if (!parsed) throw new Error('not a setup file');
      useStore.getState().load(parsed, from);
      setMessage(null);
      return true;
    } catch {
      setMessage(`Could not open ${from.name}: it is not a valid setup file.`);
      return false;
    }
  };

  const open = async () => {
    if (!confirmDiscard()) return;
    if (!canWriteFiles) {
      fileRef.current?.click();
      return;
    }
    try {
      const picked = await pickOpen();
      if (!picked) return;
      if (!loadSetup(await picked.file.text(), { name: picked.file.name, handle: picked.handle })) return;
      // Autosave needs the permission to write to the file, which the browser asks for here.
      useStore.getState().setAutosave(await mayWrite(picked.handle, true));
    } catch {
      setMessage('Could not open the file.');
    }
  };

  const saveAs = async () => {
    const s = useStore.getState();
    const name = s.file?.name ?? 'setup.json';
    try {
      if (canWriteFiles) {
        const handle = await pickSave(name, s.file?.handle);
        if (!handle) return;
        await writeFile(handle, fileText(s.project));
        s.markSaved(s.project, { name: handle.name, handle });
        s.setAutosave(true);
      } else {
        // The browser saves a copy in its download folder, or asks where to put it.
        download(name, fileText(s.project), 'application/json');
        s.markSaved(s.project, { name, handle: null });
        setDownloadNote(true);
      }
      setMessage(null);
    } catch {
      setMessage('Could not save the file.');
    }
  };

  const save = async () => {
    const s = useStore.getState();
    if (!s.file?.handle) return saveAs();
    try {
      await writeFile(s.file.handle, fileText(s.project));
      s.markSaved(s.project);
      setMessage(null);
    } catch {
      setMessage(`Could not write to ${s.file.name}. Use Save as to choose a file.`);
    }
  };

  // Autosave: write to the file a moment after the last change.
  useEffect(() => {
    if (!unsaved || !autosave || !file?.handle) return;
    const { handle, name } = file;
    const timer = setTimeout(async () => {
      // A write that is still running marks the setup as saved when it ends, which starts this timer again.
      if (writing.current) return;
      writing.current = true;
      const current = useStore.getState().project;
      try {
        await writeFile(handle, fileText(current));
        if (useStore.getState().file?.handle === handle) useStore.getState().markSaved(current);
      } catch {
        useStore.getState().setAutosave(false);
        setMessage(`Autosave could not write to ${name} and is now off. Use Save.`);
      } finally {
        writing.current = false;
      }
    }, AUTOSAVE_DELAY);
    return () => clearTimeout(timer);
  }, [project, saved, unsaved, autosave, file]);

  // Without autosave, remind of unsaved changes every five minutes.
  useEffect(() => {
    if (!unsaved || autosaving) {
      setReminder(false);
      return;
    }
    const timer = setInterval(() => setReminder(true), REMINDER_INTERVAL);
    return () => clearInterval(timer);
  }, [unsaved, autosaving]);

  // The browser asks before the page is closed or reloaded with unsaved changes.
  useEffect(() => {
    if (!unsaved) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [unsaved]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void save();
        return;
      }
      const el = e.target as HTMLElement;
      if (el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA') return;
      const st = useStore.getState();
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) st.redo();
        else st.undo();
      } else if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        st.redo();
      } else if (mod && e.key.toLowerCase() === 'c') {
        st.copy();
      } else if (mod && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        st.paste();
      } else if (mod && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        st.selectAll();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        st.deleteSelected();
      } else if (e.key.toLowerCase() === 'r' && !mod) {
        st.rotateSelected();
      } else if (e.key.toLowerCase() === 'm' && !mod) {
        st.flipSelected();
      } else if (e.key === 'Escape') {
        if (st.placingNote) st.setPlacingNote(false);
        else st.select(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // The display options close on a click anywhere outside them.
  useEffect(() => {
    if (!displayOpen) return;
    const close = (e: PointerEvent) => {
      if (!displayRef.current?.contains(e.target as Node)) setDisplayOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setDisplayOpen(false);
    window.addEventListener('pointerdown', close);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [displayOpen]);

  const canvasCenter = () => {
    const r = svgRef.current?.getBoundingClientRect();
    const v = useStore.getState().view;
    const n = useStore.getState().project.components.length;
    // Offset each click-added component a little so they do not stack exactly.
    return { x: ((r?.width ?? 800) / 2 - v.x) / v.k + (n % 5) * 20, y: ((r?.height ?? 500) / 2 - v.y) / v.k + (n % 5) * 20 };
  };

  const startResize = (e: React.PointerEvent) => {
    e.preventDefault();
    const startY = e.clientY;
    const startH = tableHeight;
    const move = (ev: PointerEvent) => setTableHeight(Math.min(600, Math.max(90, startH + startY - ev.clientY)));
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const exportDrawing = async (kind: 'svg' | 'png') => {
    if (!svgRef.current) return;
    const ok = kind === 'svg' ? exportSvg(svgRef.current) : await exportPng(svgRef.current);
    setMessage(ok ? null : 'Nothing to export yet.');
  };

  const st = useStore.getState();
  const warnings = sol.warnings.length;

  return (
    <div className="app" style={{ gridTemplateRows: `auto minmax(0, 1fr) ${tableOpen ? tableHeight : 34}px` }}>
      <header className="toolbar">
        <strong>Aerosol Setup Designer</strong>
        <button data-tour="file" onClick={() => confirmDiscard() && st.load(emptyProject())}>New</button>
        <button data-tour="file" onClick={() => void open()}>Open</button>
        <button data-tour="file" title="Save (Ctrl+S)" onClick={() => void save()}>
          Save
        </button>
        <button data-tour="file" title="Save to another file" onClick={() => void saveAs()}>
          Save as
        </button>
        <button data-tour="file" onClick={() => confirmDiscard() && st.load(exampleProject())}>Example</button>
        <span data-tour="file" className={unsaved ? 'filestate unsaved' : 'filestate'} title={file ? file.name : 'This setup is not in a file yet'}>
          {file?.name ?? 'No file'}
          {unsaved ? ' · unsaved changes' : file ? ' · saved' : ''}
        </span>
        <label
          data-tour="file"
          className="themepick"
          title={
            !canWriteFiles
              ? 'This browser cannot write to a file it has opened. Autosave works in Chrome and Edge.'
              : !file?.handle
                ? 'Save the setup to a file first.'
                : 'Writes each change to the file a moment after it is made.'
          }
        >
          <input
            type="checkbox"
            checked={autosaving}
            disabled={!file?.handle}
            onChange={async (e) => {
              const on = e.target.checked;
              st.setAutosave(on && !!file?.handle && (await mayWrite(file.handle, true)));
            }}
          />
          Autosave
        </label>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void f.text().then((text) => loadSetup(text, { name: f.name, handle: null }));
            e.target.value = '';
          }}
        />
        <span className="sep" />
        <button disabled={!canUndo} onClick={() => st.undo()}>
          Undo
        </button>
        <button disabled={!canRedo} onClick={() => st.redo()}>
          Redo
        </button>
        <button onClick={() => st.requestFit()}>Fit view</button>
        <button
          className={placingNote ? 'active' : ''}
          title="Add a title or a remark: click here, then click on the drawing where the text goes. Or drag this button onto the drawing."
          draggable
          onDragStart={(e) => {
            e.dataTransfer.setData('text/plain', NOTE_DRAG);
            e.dataTransfer.effectAllowed = 'copy';
          }}
          onClick={() => st.setPlacingNote(!placingNote)}
        >
          Add text
        </button>
        <span className="sep" />
        <label className="themepick" data-tour="view">
          Theme
          <select value={theme} onChange={(e) => st.setTheme(e.target.value as ThemeName)}>
            <option value="working">Working (color)</option>
            <option value="publication">Publication (line art)</option>
          </select>
        </label>
        <label className="themepick" data-tour="view">
          Tubes
          <select value={project.curved ? 'curved' : 'square'} onChange={(e) => st.update((p) => ({ ...p, curved: e.target.value === 'curved' }))}>
            <option value="square">Square corners</option>
            <option value="curved">Curved</option>
          </select>
        </label>
        <span className="popwrap" ref={displayRef} data-tour="view">
          <button className={displayOpen ? 'active' : ''} title="Choose which information the drawing shows" onClick={() => setDisplayOpen(!displayOpen)}>
            Display options ▾
          </button>
          {displayOpen && (
            <div className="popover">
              <h3>Show on drawing</h3>
              <DisplayOptions />
            </div>
          )}
        </span>
        <span className="sep" />
        <button className="primary" data-tour="export" onClick={() => void exportDrawing('svg')}>
          Export SVG
        </button>
        <button data-tour="export" onClick={() => void exportDrawing('png')}>
          Export PNG
        </button>
        <span className="spacer" />
        {message && <span className="bad">{message}</span>}
        {!message && project.tubes.length > 0 && (
          <span data-tour="status" className={warnings ? 'bad' : 'ok'}>{warnings ? `${warnings} warning${warnings > 1 ? 's' : ''}` : 'Flows solved · 0 warnings'}</span>
        )}
        <button className="infobutton help" data-tour="help" title="How to use the app: a short guided tour" aria-label="How to use the app" onClick={() => setTourOpen(true)}>
          ?
        </button>
        <button className="infobutton" title="About: contact, license and credits" aria-label="About: contact, license and credits" onClick={() => setAboutOpen(true)}>
          i
        </button>
      </header>

      <Palette onNewCustom={() => setCustomOpen(true)} canvasCenter={canvasCenter} />

      <main className="canvaswrap" data-tour="canvas">
        <Canvas sol={sol} svgRef={svgRef} />
        <div className="notices">
          {recoveries.slice(0, RECOVERY_SHOWN).map((recovery) => (
            <div key={recovery.key} className="notice">
              Unsaved work{recovery.name ? ` on ${recovery.name}` : ''} from {new Date(recovery.time).toLocaleString()} was found in this browser.
              <button
                className="primary"
                onClick={() => {
                  if (!confirmDiscard()) return;
                  st.restore(recovery.project);
                  // This tab keeps it from now on.
                  storeCopy(recovery.project, recovery.name, recovery.time);
                  dropRecovery(recovery.key);
                }}
              >
                Restore
              </button>
              <button onClick={() => dropRecovery(recovery.key)}>Discard</button>
            </div>
          ))}
          {placingNote && (
            <div className="notice">
              Click on the drawing where the text goes.
              <button onClick={() => st.setPlacingNote(false)}>Cancel (Esc)</button>
            </div>
          )}
          {downloadNote && (
            <div className="notice">
              <div>
                This browser cannot write to a file it has opened, so each Save downloads a new copy.
                <br />
                To overwrite the old file, switch on "Always ask you where to save files" in the browser settings and pick the old file, or use Chrome or Edge.
              </div>
              <button onClick={() => setDownloadNote(false)}>Dismiss</button>
            </div>
          )}
          {reminder && (
            <div className="notice">
              This setup has unsaved changes.
              <button onClick={() => (setReminder(false), void save())}>Save</button>
              <button onClick={() => setReminder(false)}>Dismiss</button>
            </div>
          )}
          {catalogErrors.length > 0 && (
            <div className="notice bad">
              <div>
                {catalogErrors.slice(0, 4).map((m) => (
                  <div key={m}>{m}</div>
                ))}
                {catalogErrors.length > 4 && <div>And {catalogErrors.length - 4} more.</div>}
              </div>
              <button onClick={() => setCatalogErrors([])}>Dismiss</button>
            </div>
          )}
        </div>
        {project.components.length === 0 && (
          <div className="emptyhint">
            Drag components from the library onto the canvas, then drag from port to port to add tubing.
            <br />
            Or load the <button className="link inline" onClick={() => confirmDiscard() && st.load(exampleProject())}>example setup</button>.
          </div>
        )}
      </main>

      <Inspector sol={sol} />

      <section className="tablepanel" data-tour="table">
        {tableOpen && <div className="resizer" onPointerDown={startResize} title="Drag to resize" />}
        <TubeTable sol={sol} open={tableOpen} onToggle={() => setTableOpen((o) => !o)} onExportCsv={() => download('tubing.csv', tubesCsv(project, sol), 'text/csv')} onExportInstruments={() => download('instruments.csv', instrumentsCsv(project, sol), 'text/csv')} />
      </section>

      {customOpen && <CustomTypeDialog onClose={() => setCustomOpen(false)} />}
      {aboutOpen && <AboutDialog onClose={() => setAboutOpen(false)} />}
      {methods !== null && <MethodsDialog section={methods} onClose={() => st.showMethods(null)} />}
      {tourOpen && (
        <Tour
          onClose={() => {
            setTourOpen(false);
            markGuideSeen();
          }}
        />
      )}
    </div>
  );
}
