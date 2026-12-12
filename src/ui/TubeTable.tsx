import { tubeRows } from '../io/csv';
import type { Solution } from '../solver/solve';
import { useStore } from '../store';
import { NumInput } from './NumInput';

export function TubeTable({
  sol,
  open,
  onToggle,
  onExportCsv,
  onExportInstruments,
}: {
  sol: Solution;
  open: boolean;
  onToggle: () => void;
  onExportCsv: () => void;
  onExportInstruments: () => void;
}) {
  const project = useStore((s) => s.project);
  const selection = useStore((s) => s.selection);
  const st = useStore.getState();
  const rows = tubeRows(project, sol);

  return (
    <>
      <div className="tablebar">
        <button className="mini" onClick={onToggle} title={open ? 'Collapse table' : 'Expand table'}>
          {open ? '▾' : '▸'}
        </button>
        <b>Tubing sections</b>
        <span className="count">{rows.length}</span>
        <span className="spacer" />
        <button onClick={onExportInstruments} title="Flow, dilution, expected concentrations, time and losses for each instrument">
          Export instruments CSV
        </button>
        <button onClick={onExportCsv} disabled={!rows.length}>
          Export tubing CSV
        </button>
      </div>
      <div className="tablewrap" hidden={!open}>
        <table>
          <thead>
            <tr>
              <th>ID</th>
              <th>From</th>
              <th>To</th>
              <th>Material</th>
              <th className="n">Inner d. (mm)</th>
              <th className="n">Length (cm)</th>
              <th className="n" title="Number of 90° bends in the real tube">Bends</th>
              <th className="n">Flow (L/min)</th>
              <th className="n">Velocity (m/s)</th>
              <th className="n">Re</th>
              <th className="n">ΔP (Pa)</th>
              <th className="n">Residence (s)</th>
              <th className="n">Total dilution</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr
                key={r.tube.id}
                className={selection?.kind === 'tube' && selection.id === r.tube.id ? 'sel' : ''}
                onClick={() => st.select({ kind: 'tube', id: r.tube.id })}
              >
                <td>{r.tube.name}</td>
                <td>{r.from}</td>
                <td>{r.to}</td>
                <td>
                  <i className="swatch" style={{ background: r.material?.color }} />
                  <select value={r.tube.materialId} onChange={(e) => st.patchTube(r.tube.id, { materialId: e.target.value })}>
                    {project.materials.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="n">
                  <NumInput value={r.tube.diameter} min={0.1} onChange={(d) => d !== null && st.patchTube(r.tube.id, { diameter: d }, `d:${r.tube.id}`)} />
                </td>
                <td className="n">
                  <NumInput value={r.tube.length} min={0} allowEmpty placeholder="—" onChange={(l) => st.patchTube(r.tube.id, { length: l }, `l:${r.tube.id}`)} />
                </td>
                <td className="n">
                  <NumInput value={r.tube.bends ?? 0} min={0} onChange={(n) => n !== null && st.patchTube(r.tube.id, { bends: n }, `b:${r.tube.id}`)} />
                </td>
                <td className="n">{r.flow}</td>
                <td className="n">{r.velocity}</td>
                <td className="n">{r.reynolds}</td>
                <td className="n">{r.pressureDrop || '—'}</td>
                <td className="n">{r.residence || '—'}</td>
                <td className="n">{r.dilution}</td>
              </tr>
            ))}
            {!rows.length && (
              <tr>
                <td colSpan={13} className="empty">
                  No tubing yet. Drag from one port to another to connect components.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
