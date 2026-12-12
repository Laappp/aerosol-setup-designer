import { typeMap } from '../library/builtin';
import { endLabel } from '../model/notes';
import type { Material, Project, Tube, TubeEnd } from '../model/types';
import { formatConc, formatDilution, formatNumber, residenceTime, velocity, type Solution } from '../solver/solve';

export interface TubeRow {
  tube: Tube;
  /** Upstream and downstream component labels, following the solved flow direction. */
  from: string;
  to: string;
  material: Material | undefined;
  flow: string;
  velocity: string;
  reynolds: string;
  /** Pressure drop in Pa; empty when the length or flow is not known. */
  pressureDrop: string;
  /** Residence time in s; empty when the length or flow is not known. */
  residence: string;
  dilution: string;
}

export function tubeRows(project: Project, sol: Solution): TubeRow[] {
  const label = (end: TubeEnd) => endLabel(project, end);
  return project.tubes.map((tube) => {
    const q = sol.flows[tube.id];
    const flipped = q === null ? sol.excess[tube.id] === -1 : q < 0;
    const v = q === null ? null : velocity(q, tube.diameter);
    const rt = q === null ? null : residenceTime(q, tube.diameter, tube.length);
    return {
      tube,
      from: label(flipped ? tube.to : tube.from),
      to: label(flipped ? tube.from : tube.to),
      material: project.materials.find((m) => m.id === tube.materialId),
      flow: q === null ? (sol.excess[tube.id] ? 'excess' : '?') : formatNumber(q),
      velocity: v === null ? '?' : formatNumber(v),
      reynolds: typeof sol.reynolds[tube.id] === 'number' ? String(Math.round(sol.reynolds[tube.id] as number)) : '?',
      pressureDrop: typeof sol.pressureDrop[tube.id] === 'number' ? formatNumber(sol.pressureDrop[tube.id] as number) : '',
      residence: rt === null ? '' : formatNumber(rt),
      dilution: formatDilution(sol.conc[tube.id]),
    };
  });
}

const cell = (v: string | number) => {
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function tubesCsv(project: Project, sol: Solution): string {
  const header = ['ID', 'From', 'To', 'Material', 'Inner diameter (mm)', 'Length (cm)', '90° bends', 'Flow (L/min)', 'Velocity (m/s)', 'Reynolds number', 'Pressure drop (Pa)', 'Residence time (s)', 'Total dilution', ...sol.sizes.map((d) => `Penetration ${d} nm (%)`)];
  const lines = tubeRows(project, sol).map((r) =>
    [r.tube.name, r.from, r.to, r.material?.name ?? '', r.tube.diameter, r.tube.length ?? '', r.tube.bends ?? 0, r.flow, r.velocity, r.reynolds, r.pressureDrop, r.residence, r.dilution, ...sol.tubePen[r.tube.id].map((p) => (p === null ? '' : (p * 100).toFixed(1)))].map(cell).join(','),
  );
  return [header.map(cell).join(','), ...lines].join('\n') + '\n';
}

/** One row per instrument: its flow and what the setup delivers to it. */
export function instrumentsCsv(project: Project, sol: Solution): string {
  const types = typeMap(project);
  const text = (v: number | null | undefined) => (v === null || v === undefined ? '' : formatConc(v));
  const header = [
    'Instrument', 'Make and model', 'Sample flow (L/min)', 'Total dilution', 'Number conc. (#/cm3)', 'Mass conc. (ug/m3)',
    ...sol.gases, 'Time from inlet (s)', 'Inlet pressure vs ambient (kPa)', ...sol.sizes.map((d) => `Penetration ${d} nm (%)`),
  ];
  const lines = project.components
    .filter((c) => types.get(c.typeId)?.behavior === 'instrument')
    .map((c) =>
      [
        c.label, types.get(c.typeId)!.name, Number(c.params.flow), formatDilution(sol.instrumentConc[c.id]),
        text(sol.instrumentNumber[c.id]), text(sol.instrumentMass[c.id]),
        ...sol.gases.map((_, i) => text(sol.instrumentGas[c.id]?.[i])),
        sol.instrumentTime[c.id] === null ? '' : formatNumber(sol.instrumentTime[c.id] as number),
        sol.instrumentPressure[c.id] == null ? '' : ((sol.instrumentPressure[c.id] as number) / 1000).toFixed(2),
        ...sol.sizes.map((_, i) => (sol.instrumentPen[c.id]?.[i] == null ? '' : ((sol.instrumentPen[c.id][i] as number) * 100).toFixed(1))),
      ].map(cell).join(','),
    );
  return [header.map(cell).join(','), ...lines].join('\n') + '\n';
}
