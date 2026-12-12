import { useState } from 'react';
import type { ComponentType, Side } from '../model/types';
import { entryLine, expandEntry, type CatalogEntry } from '../library/catalog';
import { UNITS, toBase } from '../model/units';
import { uid, useStore } from '../store';
import { NumInput } from './NumInput';

export function CustomTypeDialog({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState('');
  const [make, setMake] = useState('');
  const [isCpc, setIsCpc] = useState(false);
  const [cutoff, setCutoff] = useState<number | null>(10);
  // The numbers are kept as typed, in these units; the entry gets them in L/min and nm.
  const [flowUnit, setFlowUnit] = useState('L/min');
  const [cutoffUnit, setCutoffUnit] = useState('nm');
  const [info, setInfo] = useState('');
  const [flow, setFlow] = useState<number | null>(1);
  const [side, setSide] = useState<Side>('left');
  const [exhaust, setExhaust] = useState(false);
  const [vacuum, setVacuum] = useState(false);
  const [air, setAir] = useState(false);
  const [copied, setCopied] = useState(false);
  /** Keep it in "My components", or in this setup only. */
  const [keep, setKeep] = useState(true);
  const [failed, setFailed] = useState(false);
  // Only someone who runs the app from their own disk can edit components.js.
  const local = location.protocol === 'file:';
  const valid = name.trim() !== '' && flow !== null;

  // The instrument as an entry of components.js; the app builds its type from the same entry.
  const entry: CatalogEntry = {
    id: `${make} ${name}`.toLowerCase().replace(/[^a-z0-9]+/g, '') || 'instrument',
    kind: isCpc ? 'cpc' : 'instrument',
    ...(make.trim() ? { make: make.trim(), model: name.trim() } : { name: name.trim() }),
    flow: toBase('flow', flowUnit, flow ?? 0),
    ...(isCpc ? { cutoff: cutoff === null ? 10 : toBase('size', cutoffUnit, cutoff) } : {}),
    ...(side !== 'left' ? { inlet: side } : {}),
    ...(exhaust ? { exhaust: true } : {}),
    ...(vacuum || air ? { aux: [...(vacuum ? ['vacuum' as const] : []), ...(air ? ['air' as const] : [])] } : {}),
    ...(info.trim() ? { info: info.trim() } : {}),
  };
  const line = entryLine(entry);

  const save = () => {
    if (!valid) return;
    // A random id keeps it apart from the components of components.js and from other custom ones.
    const own = { ...entry, id: `custom-${uid()}` };
    if (keep) {
      if (!useStore.getState().addMine(own)) {
        setFailed(true);
        return;
      }
    } else {
      const type: ComponentType = { ...expandEntry(own), custom: true };
      useStore.getState().addCustomType(type);
    }
    onClose();
  };

  return (
    <div className="overlay" onPointerDown={onClose}>
      <form
        className="dialog"
        onPointerDown={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <div className="title">Custom instrument</div>
        <div className="sub">An instrument that is not in the component list.</div>
        <label className="field">
          <span>Make</span>
          <input autoFocus value={make} onChange={(e) => setMake(e.target.value)} placeholder="optional, e.g. Kanomax" />
          <span className="unit" />
        </label>
        <label className="field">
          <span>Model</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. PTR-MS" />
          <span className="unit" />
        </label>
        <label className="field withunit">
          <span>Sample flow</span>
          <NumInput value={flow} min={0} allowEmpty onChange={setFlow} />
          <select className="unitpick" value={flowUnit} title="Unit" onChange={(e) => setFlowUnit(e.target.value)}>
            {UNITS.flow.map((u) => (
              <option key={u.id}>{u.id}</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Inlet side</span>
          <select value={side} onChange={(e) => setSide(e.target.value as Side)}>
            <option value="left">Left</option>
            <option value="top">Top</option>
            <option value="right">Right</option>
            <option value="bottom">Bottom</option>
          </select>
          <span className="unit" />
        </label>
        <label className="check">
          <input type="checkbox" checked={isCpc} onChange={(e) => setIsCpc(e.target.checked)} />
          This is a CPC (can follow a PSM and be chosen in an SMPS)
        </label>
        {isCpc && (
          <label className="field withunit">
            <span>Cut-off size d50</span>
            <NumInput value={cutoff} min={0} allowEmpty onChange={setCutoff} />
            <select className="unitpick" value={cutoffUnit} title="Unit" onChange={(e) => setCutoffUnit(e.target.value)}>
              {UNITS.size.map((u) => (
                <option key={u.id}>{u.id}</option>
              ))}
            </select>
          </label>
        )}
        <label className="field">
          <span>Info</span>
          <input value={info} onChange={(e) => setInfo(e.target.value)} placeholder="optional: working principle, working liquid" />
          <span className="unit" />
        </label>
        <label className="check">
          <input type="checkbox" checked={exhaust} onChange={(e) => setExhaust(e.target.checked)} />
          Exhaust port on the opposite side (same flow out)
        </label>
        <label className="check">
          <input type="checkbox" checked={vacuum} onChange={(e) => setVacuum(e.target.checked)} />
          Vacuum port
        </label>
        <label className="check">
          <input type="checkbox" checked={air} onChange={(e) => setAir(e.target.checked)} />
          Compressed air port
        </label>
        <label className="check keep">
          <input type="checkbox" checked={keep} onChange={(e) => (setKeep(e.target.checked), setFailed(false))} />
          Keep in My components
        </label>
        <p className="hint">
          {keep ? 'Offered in every setup you make in this browser. Nobody else sees it unless you share a setup or an export.' : 'Saved in this setup only.'}
        </p>
        {failed && <p className="bad">This browser does not let the app keep data. Untick the box to save it in this setup only.</p>}
        {local && valid && (
          <>
            <textarea className="entryline" readOnly rows={3} value={line} onFocus={(e) => e.target.select()} />
            <button
              type="button"
              className="link"
              onClick={() => {
                // Copying can be refused outside a secure page; the text stays selectable by hand.
                void navigator.clipboard?.writeText(line).then(() => setCopied(true), () => setCopied(false));
              }}
            >
              {copied ? 'Copied' : 'Copy the line for components.js'}
            </button>
          </>
        )}
        <div className="buttons end">
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="primary" disabled={!valid}>
            {keep ? 'Add to My components' : 'Add to this setup'}
          </button>
        </div>
      </form>
    </div>
  );
}
