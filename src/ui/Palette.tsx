import { useRef, useState } from 'react';
import { download } from '../io/export';
import { MINE_FILE, mineText } from '../library/mine';
import type { Category, ComponentType } from '../model/types';
import { allTypes, useStore } from '../store';
import { formatNumber } from '../solver/solve';

const CATEGORIES: Category[] = ['Instruments', 'Flow', 'Conditioning', 'Diluters'];

/** Instruments by manufacturer: generic ones first, then makes in alphabetical order, the user's own last. */
function byMake(list: ComponentType[]): { title: string; list: ComponentType[] }[] {
  const title = (t: ComponentType) => t.make ?? (t.custom ? 'Custom' : 'Generic');
  const rank = (s: string) => (s === 'Generic' ? 0 : s === 'Custom' ? 2 : 1);
  const titles = [...new Set(list.map(title))].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
  return titles.map((s) => ({ title: s, list: list.filter((t) => title(t) === s) }));
}

export function Palette({ onNewCustom, canvasCenter }: { onNewCustom: () => void; canvasCenter: () => { x: number; y: number } }) {
  const project = useStore((s) => s.project);
  const [query, setQuery] = useState('');
  /** The one manufacturer group that is open; a search opens every group that has a match. */
  const [openMake, setOpenMake] = useState<string | null>('TSI');
  /** Categories the user closed. */
  const [closed, setClosed] = useState<Category[]>(['Conditioning', 'Diluters']);
  const searching = query.trim() !== '';
  const mine = useStore((s) => s.mine);
  const [mineOpen, setMineOpen] = useState(true);
  const [mineNote, setMineNote] = useState<string[]>([]);
  const mineFile = useRef<HTMLInputElement>(null);
  const found = (t: ComponentType) => !t.hidden && t.name.toLowerCase().includes(query.trim().toLowerCase());
  const mineIds = new Set(mine.types.map((t) => t.id));
  // The user's own components have a group of their own; the copies a setup has of them are not listed again.
  const types = allTypes(project).filter((t) => !mineIds.has(t.id) && found(t));
  const mineFound = mine.types.filter(found);

  const importMine = (text: string, name: string) => {
    const result = useStore.getState().importMine(text);
    if (result === null) setMineNote([`${name} is not a file of exported components.`]);
    else if (result === 'full') setMineNote(['This browser does not let the app keep data, so nothing was imported.']);
    else {
      setMineOpen(true);
      setMineNote([`${result.added} added, ${result.replaced} replaced.`, ...result.errors]);
    }
  };

  const item = (t: ComponentType) => {
    const isMine = mineIds.has(t.id);
    const inUse = project.components.some((c) => c.typeId === t.id);
    return (
      <div
        key={t.id}
        className="item"
        draggable
        title="Drag onto the canvas, or click to add"
        onDragStart={(e) => {
          e.dataTransfer.setData('text/plain', t.id);
          e.dataTransfer.effectAllowed = 'copy';
        }}
        onClick={() => {
          const c = canvasCenter();
          useStore.getState().addComponent(t.id, c.x, c.y);
        }}
      >
        <span>{t.name}</span>
        {typeof t.params.flow === 'number' && t.category === 'Instruments' && <small>{formatNumber(t.params.flow)} L/min</small>}
        {(isMine || (t.custom && !inUse)) && (
          <button
            className="mini"
            title={isMine ? 'Remove from My components' : 'Remove custom instrument'}
            onClick={(e) => {
              e.stopPropagation();
              if (!isMine) useStore.getState().removeCustomType(t.id);
              else if (window.confirm(`Remove ${t.name} from My components? Setups that use it keep it.`)) useStore.getState().removeMine(t.id);
            }}
          >
            ×
          </button>
        )}
      </div>
    );
  };

  return (
    <aside className="panel palette" data-tour="palette">
      <input placeholder="Search components" value={query} onChange={(e) => setQuery(e.target.value)} />
      {CATEGORIES.map((cat) => {
        const list = types.filter((t) => t.category === cat);
        if (!list.length) return null;
        // A search opens every category that has a match.
        const catOpen = searching || !closed.includes(cat);
        return (
          <div key={cat}>
            <button
              className="group category"
              aria-expanded={catOpen}
              onClick={() => setClosed(catOpen ? [...closed, cat] : closed.filter((c) => c !== cat))}
            >
              <span>{catOpen ? '▾' : '▸'}</span>
              {cat}
              <small>{list.length}</small>
            </button>
            {!catOpen
              ? null
              : cat === 'Instruments'
              ? byMake(list).map((g) => {
                  const open = searching || openMake === g.title;
                  return (
                    <div key={g.title} className="make">
                      <button className="group" aria-expanded={open} onClick={() => setOpenMake(openMake === g.title ? null : g.title)}>
                        <span>{open ? '▾' : '▸'}</span>
                        {g.title}
                        <small>{g.list.length}</small>
                      </button>
                      {open && g.list.map(item)}
                    </div>
                  );
                })
              : list.map(item)}
          </div>
        );
      })}
      {mineFound.length > 0 && (
        <div>
          <button className="group category" aria-expanded={searching || mineOpen} onClick={() => setMineOpen(!mineOpen)}>
            <span>{searching || mineOpen ? '▾' : '▸'}</span>
            My components
            <small>{mineFound.length}</small>
          </button>
          {(searching || mineOpen) && mineFound.map(item)}
        </div>
      )}
      <button className="link" onClick={onNewCustom}>
        + Custom instrument…
      </button>
      <div className="mineio">
        <span>My components:</span>
        <button
          className="link inline"
          disabled={!mine.entries.length}
          title="Saves your own components to a file, as a backup or for another computer"
          onClick={() => download(MINE_FILE, mineText(mine.entries), 'application/json')}
        >
          Export
        </button>
        <button className="link inline" title="Adds the components of an exported file to this browser" onClick={() => mineFile.current?.click()}>
          Import
        </button>
        <input
          ref={mineFile}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void f.text().then((text) => importMine(text, f.name));
            e.target.value = '';
          }}
        />
      </div>
      {mine.entries.length > 0 && <p className="hint">Kept in this browser only. Export them now and then: clearing the browser data removes them.</p>}
      {mineNote.map((line, i) => (
        <p key={i} className="hint">{line}</p>
      ))}
    </aside>
  );
}
