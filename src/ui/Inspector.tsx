import { useState } from 'react';
import { endOn, type ComponentInstance, type ComponentType, type Material, type Note, type NoteBox, type Tube, type TubeEnd } from '../model/types';
import { BOX_MIN, endLabel } from '../model/notes';
import { overWhite, swatchesInUse } from '../model/colors';
import { CANVAS_HEIGHTS, ICONS, iconOf, iconSizeOf, withIconRoom, type IconSize } from '../library/icons';
import { COMP_MIN, COMP_STEP, boxSize, snap, snapSize } from '../model/geometry';
import { UNITS, fromBase, toBase, unitOf, type Quantity } from '../model/units';
import { DASH_PRESETS, DIAMETER_PRESETS, typeMap } from '../library/builtin';
import { flowRegime } from '../solver/losses';
import { GAS_PREFIX, MFC_UNITS, STANDARD_TEMPERATURES, ejector, mfcFlow, formatConc, formatDilution, formatNumber, formatPressure, residenceTime, tubeVolume, velocity, type Solution } from '../solver/solve';
import { allTypes, uid, useStore } from '../store';
import { NumInput } from './NumInput';
import { DISPLAY_OPTIONS } from './theme';
import { METHOD, type MethodSection } from './methods';

const ICON_SIZE_NAMES = { S: 'Small', M: 'Medium', L: 'Large' } as const;

/** Small, medium or large icon; value null = several icons of different sizes, none marked. */
function IconSizeButtons({ value, onChange }: { value: IconSize | null; onChange: (size: IconSize) => void }) {
  return (
    <Field label="Icon size">
      <div className="sizes">
        {(['S', 'M', 'L'] as const).map((s) => (
          <button key={s} type="button" className={value === s ? 'on' : undefined} title={`${ICON_SIZE_NAMES[s]}: every icon at ${Math.round((CANVAS_HEIGHTS[s] / CANVAS_HEIGHTS.L) * 100)} %`} onClick={() => onChange(s)}>
            {s}
          </button>
        ))}
      </div>
    </Field>
  );
}

/** Value of the icon menu for "the icon of the component type". */
const DEFAULT_ICON = '@default';

function Field({ label, unit, children }: { label: string; unit?: string; children: React.ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      <span className="unit">{unit}</span>
    </label>
  );
}

/** Background of a box: a color and its opacity; unset fill = none. */
interface Bg {
  fill?: string;
  opacity?: number;
}

/**
 * Background of a box, the same control for text boxes and for instruments and other boxes: a color, its opacity,
 * and the backgrounds the drawing already uses, so boxes can share one (the color legend names them).
 * value null = several boxes with different backgrounds. key groups the edits of one drag into one undo step.
 */
function Background({ value, onChange, undoKey }: { value: Bg | null; onChange: (bg: Bg, key?: string) => void; undoKey: string }) {
  const project = useStore((s) => s.project);
  const used = swatchesInUse(project);
  const names = project.colorNames ?? {};
  const fill = value?.fill;
  const opacity = value?.opacity ?? 1;
  const current = fill ? overWhite(fill, opacity) : null;
  return (
    <>
      <label className="check">
        <input
          type="checkbox"
          checked={!!fill}
          ref={(el) => {
            if (el) el.indeterminate = value === null;
          }}
          onChange={(e) => onChange(e.target.checked ? { fill: '#dbeafe', opacity: undefined } : { fill: undefined, opacity: undefined })}
        />
        Background
        {fill && <input type="color" className="swatchpick" value={fill} onChange={(e) => onChange({ fill: e.target.value.toLowerCase(), opacity: value?.opacity }, `${undoKey}:f`)} />}
      </label>
      {fill && (
        <Field label="Opacity" unit={`${Math.round(opacity * 100)} %`}>
          <input type="range" min={0} max={1} step={0.05} value={opacity} onChange={(e) => onChange({ fill, opacity: Number(e.target.value) }, `${undoKey}:o`)} />
        </Field>
      )}
      {used.length > 0 && (
        <div className="colorrow">
          <span>In use</span>
          {used.map((sw) => (
            <button
              key={sw.key}
              type="button"
              className={`colorchip${current === sw.key ? ' on' : ''}`}
              style={{ background: sw.key }}
              title={names[sw.key]?.trim() || sw.key}
              onClick={() => onChange({ fill: sw.fill, opacity: sw.opacity === 1 ? undefined : sw.opacity })}
            />
          ))}
        </div>
      )}
    </>
  );
}

/** A list of units, as on a gas row. */
function UnitSelect({ units, value, onChange }: { units: string[]; value: string; onChange: (unit: string) => void }) {
  return (
    <select className="unitpick" value={value} title="Unit" onChange={(e) => onChange(e.target.value)}>
      {units.map((u) => (
        <option key={u}>{u}</option>
      ))}
    </select>
  );
}

/**
 * A number with its unit chosen from a list. `value` is in the stored unit of the quantity. Choosing another unit keeps
 * the number shown and reads it in the new unit, so a value can be typed first and its unit picked after, as on a gas row.
 */
function UnitField({
  label,
  q,
  value,
  unit,
  onChange,
  min,
  allowEmpty,
  placeholder,
  list,
}: {
  label: string;
  q: Quantity;
  value: number | null;
  unit: string | undefined;
  onChange: (value: number | null, unit: string) => void;
  min?: number;
  allowEmpty?: boolean;
  placeholder?: string;
  list?: string;
}) {
  const u = unitOf(q, unit).id;
  const shown = value === null ? null : fromBase(q, u, value);
  return (
    <label className="field withunit">
      <span>{label}</span>
      <NumInput value={shown} min={min} allowEmpty={allowEmpty} placeholder={placeholder} list={list} onChange={(v) => onChange(v === null ? null : toBase(q, u, v), u)} />
      <UnitSelect units={UNITS[q].map((x) => x.id)} value={u} onChange={(next) => onChange(shown === null ? null : toBase(q, next, shown), next)} />
    </label>
  );
}

/** Opens "How the results are calculated" at the part that explains a value. */
function Explain({ section }: { section: MethodSection }) {
  return (
    <button type="button" className="explain" title="How this is calculated" aria-label="How this is calculated" onClick={() => useStore.getState().showMethods(section)}>
      i
    </button>
  );
}

/** Heading of the calculated values, with a link to the notes on how they are calculated. */
function CalcHead() {
  return (
    <h3 className="calchead">
      Calculated
      <button type="button" className="link" onClick={() => useStore.getState().showMethods('')}>
        How is this calculated?
      </button>
    </h3>
  );
}

function Row({ label, value, explain }: { label: string; value: string; explain?: MethodSection }) {
  return (
    <div className="kv">
      <span>
        {label}
        {explain && <Explain section={explain} />}
      </span>
      <b>{value}</b>
    </div>
  );
}

const sizeLabel = (nm: number) => (nm >= 1000 ? `${nm / 1000} µm` : `${nm} nm`);
const percent = (v: number | null | undefined) => (v === null || v === undefined ? '—' : `${(v * 100).toFixed(1)} %`);
const seconds = (v: number | null | undefined) => (v === null || v === undefined ? '—' : `${formatNumber(v)} s`);

/** Fraction of particles that gets through, one row per loss size. */
function Penetration({ sizes, values }: { sizes: number[]; values: (number | null)[] | undefined }) {
  return (
    <>
      {sizes.map((d, i) => (
        // One link for the whole group of sizes.
        <Row key={d} label={`Penetration ${sizeLabel(d)}`} value={percent(values?.[i])} explain={i === 0 ? METHOD.penetration : undefined} />
      ))}
    </>
  );
}

/** Gases offered for a gas cylinder; any other can be typed. */
const CYLINDER_GASES = ['CO2', 'CO', 'NO', 'NO2', 'SO2', 'CH4', 'N2O', 'NH3', 'H2S', 'O2', 'H2', 'C3H8'];
const GAS_UNITS = ['ppm', 'ppb', '%'];

/** A gas is listed under its name with the unit in brackets: "CO2 (ppm)". */
const gasName = (gas: string, unit: string) => `${gas} (${unit})`;
function parseGas(name: string): { gas: string; unit: string } {
  const m = /^(.*) \((ppm|ppb|%)\)$/.exec(name);
  return m ? { gas: m[1], unit: m[2] } : { gas: name, unit: 'ppm' };
}

const gasesOf = (params: Record<string, unknown>) =>
  Object.keys(params).filter((k) => k.startsWith(GAS_PREFIX)).map((k) => [k.slice(GAS_PREFIX.length), Number(params[k])] as [string, number]);

/** The gases of an inlet or a clean gas source, chosen as on a gas cylinder: a gas from the list or a typed name, a concentration and a unit. */
function GasRows({ list, onChange, sol }: { list: [string, number][]; onChange: (list: [string, number][]) => void; sol: Solution }) {
  /** The unit a gas already has in the setup, so that sources mix as one gas. */
  const unitOf = (gas: string, fallback: string) => sol.gases.map(parseGas).find((g) => g.gas === gas)?.unit ?? fallback;
  const taken = (name: string, except: number) => list.some(([n], j) => j !== except && n === name);
  // Two rows with one name would be one gas: such a change is not made.
  const rename = (i: number, name: string) => !taken(name, i) && onChange(list.map((g, j) => (j === i ? [name, g[1]] : g)));
  const free = CYLINDER_GASES.find((g) => !list.some(([n]) => parseGas(n).gas === g));
  /** Rows set to "Other": they keep their name field while a typed name passes through one from the list, as "CO" in "COS". */
  const [typed, setTyped] = useState<number[]>([]);
  return (
    <>
      {list.map(([name, value], i) => {
        const { gas, unit } = parseGas(name);
        const known = CYLINDER_GASES.includes(gas) && !typed.includes(i);
        return (
          <div key={i}>
            <div className="gasrow">
              <select
                value={known ? gas : 'other'}
                title="Gas"
                onChange={(e) => {
                  const other = e.target.value === 'other';
                  setTyped(other ? [...typed, i] : typed.filter((k) => k !== i));
                  rename(i, other ? gasName(`Gas ${i + 1}`, unit) : gasName(e.target.value, unitOf(e.target.value, unit)));
                }}
              >
                {CYLINDER_GASES.map((g) => (
                  <option key={g}>{g}</option>
                ))}
                <option value="other">Other…</option>
              </select>
              <NumInput value={value} min={0} onChange={(v) => v !== null && onChange(list.map((g, j) => (j === i ? [g[0], v] : g)))} />
              <select value={unit} title="Unit" onChange={(e) => rename(i, gasName(gas, e.target.value))}>
                {GAS_UNITS.map((u) => (
                  <option key={u}>{u}</option>
                ))}
              </select>
              <button
                className="mini"
                title="Remove"
                onClick={() => {
                  setTyped([]);
                  onChange(list.filter((_, j) => j !== i));
                }}
              >
                ×
              </button>
            </div>
            {!known && <input className="gasname" value={gas} title="Name of the gas" onChange={(e) => rename(i, gasName(e.target.value, unit))} />}
          </div>
        );
      })}
      <button className="link" onClick={() => onChange([...list, [free ? gasName(free, unitOf(free, 'ppm')) : gasName(`Gas ${list.length + 1}`, 'ppm'), 0]])}>
        + Add gas
      </button>
    </>
  );
}

/** Pressure relative to ambient as text. */
const gauge = (pa: number | null | undefined) =>
  pa === null || pa === undefined ? '—' : pa > -0.05 ? 'ambient' : `${formatPressure(-pa)} below ambient`;

const conc = (v: number | null | undefined, unit: string) => (v === null || v === undefined ? '—' : `${formatConc(v)} ${unit}`.trim());

function ComponentInspector({ comp, type, sol }: { comp: ComponentInstance; type: ComponentType; sol: Solution }) {
  const st = useStore.getState();
  /** The box as drawn: taller with a shown icon, so the size fields show what is on the canvas. */
  const drawn = withIconRoom(comp, type, !useStore((s) => s.project.hide)?.includes('icons'));
  const p = comp.params;
  /** A number parameter; q null = a number without a unit, such as a ratio. */
  const numParam = (key: string, label: string, q: Quantity | null = 'flow', min: number | undefined = 0) =>
    q === null ? (
      <Field label={label}>
        <NumInput value={Number(p[key] ?? type.params[key])} min={min} onChange={(v) => v !== null && st.setParam(comp.id, key, v)} />
      </Field>
    ) : (
      <UnitField label={label} q={q} value={Number(p[key] ?? type.params[key])} unit={comp.units?.[key]} min={min} onChange={(v, u) => v !== null && st.setParamUnit(comp.id, key, v, u)} />
    );
  /** A number parameter that can be left unset. */
  const optParam = (key: string, label: string, q: Quantity) => (
    <UnitField
      key={key}
      label={label}
      q={q}
      value={typeof p[key] === 'number' ? (p[key] as number) : null}
      unit={comp.units?.[key]}
      min={0}
      allowEmpty
      placeholder="not set"
      onChange={(v, u) => st.setParamUnit(comp.id, key, v, u)}
    />
  );
  const modelSelect = (key: 'dma' | 'cpc', label: string) => {
    const current = String(p[key] ?? type.params[key]);
    const names = allTypes(st.project, st.mine.types).filter((t) => t.kind === key && !t.hidden).map((t) => t.name);
    return (
      <Field label={label}>
        <select value={current} onChange={(e) => st.setParam(comp.id, key, e.target.value)}>
          {(names.includes(current) ? names : [current, ...names]).map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </Field>
    );
  };
  const info = type.info;
  // Gases on an inlet or a clean gas source are parameters named "gas:<name>"; the list is rewritten as a whole so the order stays.
  const gasList = Object.keys(p).filter((k) => k.startsWith(GAS_PREFIX)).map((k) => [k.slice(GAS_PREFIX.length), Number(p[k])] as [string, number]);
  const setGases = (list: [string, number][]) =>
    st.update(
      (pr) => ({
        ...pr,
        components: pr.components.map((c) =>
          c.id !== comp.id
            ? c
            : { ...c, params: { ...Object.fromEntries(Object.entries(c.params).filter(([k]) => !k.startsWith(GAS_PREFIX))), ...Object.fromEntries(list.map(([n, v]) => [GAS_PREFIX + n, v])) } },
        ),
      }),
      { key: `gas:${comp.id}` },
    );
  // A gas cylinder holds one gas; none = pure nitrogen.
  const cylinder = gasList.length ? { ...parseGas(gasList[0][0]), conc: gasList[0][1] } : null;
  const gasEditor = <GasRows list={gasList} onChange={setGases} sol={sol} />;
  const sizeMode = (p.sizeMode ?? type.params.sizeMode) === 'fixed' ? 'fixed' : 'range';
  const dilIn = sol.portFlow[`${comp.id}:in`];
  const dilOut = sol.portFlow[`${comp.id}:out`];
  /** An ejector diluter: its flows are set on it, and its outlet gives what the instruments take. */
  const ej = type.behavior === 'diluter' && p.needsAir === true ? ejector(comp, type) : null;
  const ejAir = !ej ? null : ej.air === 'orifice' ? ej.dilFlow : sol.portFlow[`${comp.id}:dil`];
  const ejTaken = -(dilOut ?? 0);
  const mfcUnit = MFC_UNITS.includes(String(p.unit)) ? String(p.unit) : 'L/min';
  /** A gas generator holds one gas, like a cylinder. */
  const generated = { ...parseGas(gasList[0]?.[0] ?? 'O3 (ppb)'), conc: gasList[0]?.[1] ?? 0 };
  // Flows of the connected outlets of a flow splitter.
  const splitFlows = type.ports.filter((port) => port.id !== 'in').map((port) => sol.portFlow[`${comp.id}:${port.id}`]).filter((q): q is number => typeof q === 'number').map(Math.abs);
  const splitUneven = splitFlows.length > 1 && Math.max(...splitFlows) - Math.min(...splitFlows) > 0.01 * Math.max(...splitFlows);

  return (
    <>
      <div className="title">{comp.label}</div>
      <div className="sub">{type.name}</div>
      {info && <p className="hint">{info}</p>}
      <h3>Properties</h3>
      <Field label={type.category === 'Instruments' ? 'Nickname' : 'Label'}>
        <input value={comp.label} placeholder={type.name} onChange={(e) => st.patchComponent(comp.id, { label: e.target.value }, `label:${comp.id}`)} />
      </Field>

      {type.behavior === 'inlet' && (
        <>
          {optParam('number', 'Number conc.', 'number')}
          {optParam('mass', 'Mass conc.', 'mass')}
          {gasEditor}
          <p className="hint">Set the concentration at the inlet to see the expected concentration at each instrument. A gas mixes with the same gas from another source only when both use the same unit.</p>
        </>
      )}
      {type.behavior === 'cleanSource' && type.params.cylinder === true && (
        <>
          <Field label="Gas">
            <select
              value={cylinder === null ? 'N2' : CYLINDER_GASES.includes(cylinder.gas) ? cylinder.gas : 'other'}
              onChange={(e) => {
                const gas = e.target.value;
                if (gas === 'N2') return setGases([]);
                // Take the unit this gas already has in the setup, so the cylinder and the inlet mix as one gas.
                const unit = sol.gases.map(parseGas).find((g) => g.gas === gas)?.unit ?? cylinder?.unit ?? 'ppm';
                setGases([[gasName(gas === 'other' ? 'Gas' : gas, unit), cylinder?.conc ?? 0]]);
              }}
            >
              <option value="N2">N2 (pure)</option>
              {CYLINDER_GASES.map((g) => (
                <option key={g}>{g}</option>
              ))}
              <option value="other">Other…</option>
            </select>
          </Field>
          {cylinder !== null && (
            <>
              {!CYLINDER_GASES.includes(cylinder.gas) && (
                <Field label="Name">
                  <input value={cylinder.gas} onChange={(e) => setGases([[gasName(e.target.value, cylinder.unit), cylinder.conc]])} />
                </Field>
              )}
              <Field label="Concentration">
                <NumInput value={cylinder.conc} min={0} onChange={(v) => v !== null && setGases([[gasName(cylinder.gas, cylinder.unit), v]])} />
              </Field>
              <Field label="Unit">
                <select value={cylinder.unit} onChange={(e) => setGases([[gasName(cylinder.gas, e.target.value), cylinder.conc]])}>
                  {GAS_UNITS.map((u) => (
                    <option key={u}>{u}</option>
                  ))}
                </select>
              </Field>
            </>
          )}
          <p className="hint">
            {cylinder === null
              ? 'Pure nitrogen: no particles and none of the gases in the setup.'
              : `The rest of the gas is nitrogen. It is listed as "${gasName(cylinder.gas, cylinder.unit)}": an inlet needs the same name and unit for the two to mix.`}
          </p>
        </>
      )}
      {type.params.generator === true && (
        <>
          <Field label={`${generated.gas} out`}>
            <NumInput value={generated.conc} min={0} onChange={(v) => v !== null && setGases([[gasName(generated.gas, generated.unit), v]])} />
          </Field>
          <Field label="Unit">
            <select value={generated.unit} onChange={(e) => setGases([[gasName(generated.gas, e.target.value), generated.conc]])}>
              {GAS_UNITS.map((u) => (
                <option key={u}>{u}</option>
              ))}
            </select>
          </Field>
          <p className="hint">
            The air leaves with this concentration, whatever entered. It is listed as "{gasName(generated.gas, generated.unit)}": an inlet needs the same name and unit for
            the two to mix.
          </p>
        </>
      )}
      {type.behavior === 'vent' && (
        <>
          {optParam('flow', 'Flow', 'flow')}
          <p className="hint">
            Not set: the outlet takes whatever arrives. A line from an inlet to an outlet is then marked "excess", and the times and losses behind it are not
            calculated.
          </p>
        </>
      )}
      {type.behavior === 'cleanSource' && type.params.cylinder !== true && (
        <>
          {gasEditor}
          <p className="hint">Gases in this air. Use the same gas and unit as on the inlet; a gas that is not listed here counts as 0.</p>
        </>
      )}
      {type.kind === 'smps' && modelSelect('dma', 'DMA')}
      {type.kind === 'smps' && modelSelect('cpc', 'CPC')}
      {type.behavior === 'instrument' && numParam('flow', 'Sample flow')}
      {type.behavior === 'psm' && numParam('flow', 'Inlet flow')}
      {typeof type.params.cut === 'number' && numParam('cut', 'Cut-off size d50', 'cut')}
      {typeof type.params.temp === 'number' && numParam('temp', 'Temperature', 'temp', undefined)}
      {typeof type.params.volume === 'number' && numParam('volume', 'Internal volume', 'volume')}
      {typeof type.params.time === 'number' && (
        <>
          {numParam('time', 'Residence time', 'time')}
          {typeof dilIn === 'number' && <Row label="Volume at this flow" value={`${formatNumber((Math.abs(dilIn) / 60) * Number(p.time ?? type.params.time))} L`} />}
        </>
      )}
      {type.kind === 'cpc' && numParam('cutoff', 'Cut-off size d50', 'size')}
      {type.kind && type.kind !== 'cpc' && (
        <>
          <Field label="Particle size">
            <select value={sizeMode} onChange={(e) => st.setParam(comp.id, 'sizeMode', e.target.value)}>
              <option value="range">Size range</option>
              <option value="fixed">Fixed size</option>
            </select>
          </Field>
          {sizeMode === 'fixed' ? (
            numParam('size', 'Size', 'size')
          ) : (
            <>
              {numParam('sizeMin', 'From', 'size')}
              {numParam('sizeMax', 'To', 'size')}
            </>
          )}
        </>
      )}
      {type.behavior === 'mfc' && (
        <>
          {/* The set point stays in the unit it is given in, as it is read on the controller. */}
          <label className="field withunit">
            <span>Setpoint</span>
            <NumInput value={Number(p.flow ?? type.params.flow)} min={0} onChange={(v) => v !== null && st.setParam(comp.id, 'flow', v)} />
            <UnitSelect units={MFC_UNITS} value={mfcUnit} onChange={(u) => st.setParam(comp.id, 'unit', u === 'L/min' ? null : u)} />
          </label>
          {(mfcUnit === 'SLPM' || mfcUnit === 'SCCM') && (
            <>
              <Field label="Standard temp." unit="°C">
                <select value={Number(p.stdTemp ?? 0)} onChange={(e) => st.setParam(comp.id, 'stdTemp', Number(e.target.value))}>
                  {STANDARD_TEMPERATURES.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </Field>
              <Row label="Volume flow at 20 °C" value={`${formatNumber(mfcFlow(p))} L/min`} />
              <p className="hint">The reference temperature of a standard flow differs between makers: 0 °C, 20 °C, 21.1 °C (70 °F) or 25 °C. See the manual of the controller.</p>
            </>
          )}
        </>
      )}
      {type.behavior === 'pump' && (
        <>
          <Field label="Flow">
            <select value={p.fixed === true ? 'fixed' : 'free'} onChange={(e) => st.setParam(comp.id, 'fixed', e.target.value === 'fixed')}>
              <option value="free">Set by the rest of the setup</option>
              <option value="fixed">Fixed</option>
            </select>
          </Field>
          {p.fixed === true && numParam('flow', 'Pump flow')}
        </>
      )}
      {type.behavior === 'valve' && (
        <Field label="State">
          <select value={p.open === false ? 'closed' : 'open'} onChange={(e) => st.setParam(comp.id, 'open', e.target.value === 'open')}>
            <option value="open">Open</option>
            <option value="closed">Closed</option>
          </select>
        </Field>
      )}
      {type.behavior === 'valve3' && (
        <Field label="Open leg">
          <select value={p.position === 'b' ? 'b' : 'a'} onChange={(e) => st.setParam(comp.id, 'position', e.target.value)}>
            <option value="a">Left</option>
            <option value="b">Right</option>
          </select>
        </Field>
      )}
      {ej && (
        <>
          {numParam('sampleFlow', 'Sample flow')}
          <Field label="Dilution air">
            <select value={ej.air} onChange={(e) => st.setParam(comp.id, 'air', e.target.value)}>
              <option value="orifice">Critical orifice inside</option>
              <option value="line">MFC in its line</option>
            </select>
          </Field>
          {ej.air === 'orifice' && numParam('dilFlow', 'Air flow')}
          {ej.air === 'orifice' && numParam('ratio', 'Ratio 1 :', null, 1)}
          <p className="hint">
            {ej.air === 'orifice'
              ? 'The ratio is the calibrated one, from concentrations. The two flows are nominal: they give the flows in the tubing and the excess, not the dilution.'
              : 'The MFC in the dilution line sets the air flow, and the ratio follows from the two flows.'}{' '}
            The instruments take what they need from the outlet. The rest leaves through the excess port, beside the outlet; Mirror (M) puts the two air ports on the
            other side.
          </p>
        </>
      )}
      {type.behavior === 'diluter' && !ej && (
        <>
          {/* The premade diluters work in one way only. */}
          {type.id === 'diluter' && (
            <Field label="Dilution">
              <select value={String(p.mode)} onChange={(e) => st.setParam(comp.id, 'mode', e.target.value)}>
                <option value="ratio">Fixed ratio</option>
                <option value="flow">Fixed dilution air flow</option>
                <option value="line">Set by the dilution line</option>
              </select>
            </Field>
          )}
          {p.mode === 'ratio' && numParam('ratio', 'Ratio 1 :', null, 1)}
          {p.mode === 'flow' && numParam('dilFlow', 'Dilution air')}
        </>
      )}
      {type.ports.map((port) => (port.aux !== 'vacuum' && port.aux !== 'air' ? null : optParam(port.id, port.aux === 'vacuum' ? 'Vacuum flow' : 'Compressed air', 'flow')))}
      {type.ports.some((port) => port.aux) && (
        <p className="hint">
          {type.ports.some((port) => port.aux === 'vacuum' || port.aux === 'air') ? 'The vacuum and compressed air ports do not change the sample flow. They' : 'The exhaust port'} can be
          hidden with "Utility ports, lines and parts" in the display options.
        </p>
      )}
      <label className="check" title="For a pump, valve or other part of the vacuum or compressed air supply">
        <input type="checkbox" checked={comp.utility === true} onChange={(e) => st.patchComponent(comp.id, { utility: e.target.checked || undefined })} />
        Utility part: hidden with the utility lines
      </label>

      {type.shape === 'box' && (
        <>
          <Field label="Width" unit="px">
            <NumInput value={boxSize(drawn, type).w} min={COMP_MIN} step={COMP_STEP} onChange={(v) => v !== null && st.patchComponent(comp.id, { w: snapSize(v) }, `cw:${comp.id}`)} />
          </Field>
          <Field label="Height" unit="px">
            <NumInput value={boxSize(drawn, type).h} min={COMP_MIN} step={COMP_STEP} onChange={(v) => v !== null && st.patchComponent(comp.id, { h: snapSize(v) }, `ch:${comp.id}`)} />
          </Field>
          <Background value={comp} undoKey={`bg:${comp.id}`} onChange={(bg, key) => st.patchComponent(comp.id, bg, key)} />
          {ICONS.size > 0 && (
            <Field label="Icon">
              <select value={comp.icon === undefined ? DEFAULT_ICON : comp.icon} onChange={(e) => st.patchComponent(comp.id, { icon: e.target.value === DEFAULT_ICON ? undefined : e.target.value })}>
                <option value={DEFAULT_ICON}>Default{type.icon ? ` (${ICONS.get(type.icon)?.name ?? type.icon})` : ' (none)'}</option>
                <option value="">None</option>
                {[...ICONS].map(([id, icon]) => (
                  <option key={id} value={id}>
                    {icon.name === id ? id : `${icon.name}: ${id}`}
                  </option>
                ))}
              </select>
            </Field>
          )}
          {iconOf(comp, type) && <IconSizeButtons value={iconSizeOf(comp)} onChange={(s) => st.patchComponent(comp.id, { iconSize: s === 'L' ? undefined : s })} />}
        </>
      )}

      <div className="buttons">
        <button onClick={() => st.rotateSelected()}>Rotate (R)</button>
        <button title="Moves the ports on one side to the other side" onClick={() => st.flipSelected()}>Mirror (M)</button>
        <button onClick={() => st.deleteSelected()}>Delete</button>
        {comp.labelOffset && <button onClick={() => st.patchComponent(comp.id, { labelOffset: undefined })}>Reset text position</button>}
        {type.shape === 'box' && (comp.w !== undefined || comp.h !== undefined) && <button onClick={() => st.patchComponent(comp.id, { w: undefined, h: undefined })}>Reset size</button>}
      </div>

      {type.behavior === 'instrument' && (
        <>
          <CalcHead />
          <Row label="Total dilution" value={formatDilution(sol.instrumentConc[comp.id])} explain={METHOD.dilution} />
          <Row label="Expected number conc." value={conc(sol.instrumentNumber[comp.id], '#/cm³')} explain={METHOD.dilution} />
          <Row label="Expected mass conc." value={conc(sol.instrumentMass[comp.id], 'µg/m³')} explain={METHOD.dilution} />
          {sol.gases.map((g, i) => (
            <Row key={g} label={`Expected ${g}`} value={conc(sol.instrumentGas[comp.id]?.[i], '')} explain={METHOD.dilution} />
          ))}
          <Row label="Time from inlet" value={seconds(sol.instrumentTime[comp.id])} explain={METHOD.time} />
          <Row label="Inlet pressure" value={gauge(sol.instrumentPressure[comp.id])} explain={METHOD.pressure} />
          <Penetration sizes={sol.sizes} values={sol.instrumentPen[comp.id]} />
          <p className="hint">
            Time, pressure and penetration need the length of every tube on the way. Losses are diffusion, settling, bends, tee branches and
            contractions in the tubing. The pressure counts the tubing only, not filters, dryers or other components.
          </p>
        </>
      )}
      {type.behavior === 'flowSplitter' && (
        <>
          <CalcHead />
          {type.ports.map((port, i) => {
            const q = sol.portFlow[`${comp.id}:${port.id}`];
            const label = port.id === 'in' ? 'Inlet' : `Outlet ${i}`;
            return <Row key={port.id} label={label} value={q === undefined ? (port.id === 'in' ? 'open' : 'plugged') : q === null ? '?' : `${formatNumber(Math.abs(q))} L/min`} />;
          })}
          {splitUneven && <p className="hint">The outlet flows differ. The splitter divides the particles most evenly when all outlets carry the same flow.</p>}
        </>
      )}
      {ej && (
        <>
          <CalcHead />
          <Row label="Sample in" value={`${formatNumber(ej.sampleFlow)} L/min`} />
          <Row label="Dilution air" value={typeof ejAir === 'number' ? `${formatNumber(ejAir)} L/min` : '?'} />
          <Row label="To instruments" value={`${formatNumber(ejTaken)} L/min`} />
          <Row label="Excess" value={typeof ejAir === 'number' ? `${formatNumber(Math.max(0, ej.sampleFlow + ejAir - ejTaken))} L/min` : '?'} />
          <Row
            explain={METHOD.flows}
            label={ej.air === 'orifice' ? 'Ratio (calibrated)' : 'Ratio (from flows)'}
            value={ej.air === 'orifice' ? `1 : ${ej.ratio}` : typeof ejAir === 'number' && ej.sampleFlow > 1e-9 ? `1 : ${formatDilution(ej.sampleFlow / (ej.sampleFlow + ejAir))}` : '?'}
          />
        </>
      )}
      {type.behavior === 'diluter' && !ej && type.params.bridge !== true && typeof dilIn === 'number' && typeof dilOut === 'number' && (
        <>
          <CalcHead />
          <Row label="Sample in" value={`${formatNumber(dilIn)} L/min`} />
          <Row label="Dilution air" value={`${formatNumber(-dilOut - dilIn)} L/min`} />
          <Row label="Out" value={`${formatNumber(dilOut)} L/min`} />
          <Row label="Ratio of this stage" value={dilIn > 1e-9 ? `1 : ${formatDilution(dilIn / -dilOut)}` : '?'} explain={METHOD.flows} />
        </>
      )}
    </>
  );
}

function TubeInspector({ tube, sol }: { tube: Tube; sol: Solution }) {
  const st = useStore.getState();
  const project = st.project;
  const name = (end: TubeEnd) => endLabel(project, end);
  const q = sol.flows[tube.id];
  const v = q === null ? null : velocity(q, tube.diameter);
  const rt = q === null ? null : residenceTime(q, tube.diameter, tube.length);
  const vol = tubeVolume(tube.diameter, tube.length);
  const re = sol.reynolds[tube.id];
  const flipped = q === null ? sol.excess[tube.id] === -1 : q < 0;
  return (
    <>
      <div className="title">Tube {tube.name}</div>
      <div className="sub">
        {flipped ? name(tube.to) : name(tube.from)} → {flipped ? name(tube.from) : name(tube.to)}
      </div>
      <h3>Properties</h3>
      <Field label="Material">
        <select value={tube.materialId} onChange={(e) => st.patchTube(tube.id, { materialId: e.target.value })}>
          {project.materials.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
      </Field>
      <UnitField
        label="Inner diameter"
        q="diameter"
        value={tube.diameter}
        unit={tube.units?.diameter}
        min={0.001}
        // The common diameters are offered in mm only.
        list={unitOf('diameter', tube.units?.diameter).id === 'mm' ? 'diameters' : undefined}
        onChange={(d, u) => d !== null && d > 0 && st.patchTube(tube.id, { diameter: d, units: { ...tube.units, diameter: u } }, `d:${tube.id}`)}
      />
      <UnitField
        label="Length"
        q="length"
        value={tube.length}
        unit={tube.units?.length}
        min={0}
        allowEmpty
        placeholder="not set"
        onChange={(l, u) => st.patchTube(tube.id, { length: l, units: { ...tube.units, length: u } }, `l:${tube.id}`)}
      />
      <Field label="90° bends">
        <NumInput value={tube.bends ?? 0} min={0} onChange={(n) => n !== null && st.patchTube(tube.id, { bends: n }, `b:${tube.id}`)} />
      </Field>
      <label className="check" title="A vacuum or compressed air line">
        <input type="checkbox" checked={tube.utility === true} onChange={(e) => st.patchTube(tube.id, { utility: e.target.checked || undefined })} />
        Utility line: hidden with the utility parts
      </label>
      <datalist id="diameters">
        {DIAMETER_PRESETS.map((d) => (
          <option key={d} value={d} />
        ))}
      </datalist>
      <div className="buttons">
        <button onClick={() => st.deleteSelected()}>Delete</button>
        {tube.label && <button onClick={() => st.patchTube(tube.id, { label: undefined })}>Reset text position</button>}
      </div>
      <p className="hint">Drag the name and flow text to move it. Drag a middle section of the tube to move it. Double-click the tube to add a bend point. Double-click a bend point to remove it. Drag an end of the tube off its port to leave it loose, for example while an instrument is swapped; drop a loose end on a free port to connect it.</p>
      <CalcHead />
      <Row label="Flow" value={q === null ? (sol.excess[tube.id] ? 'excess, size unknown' : 'undetermined') : `${formatNumber(q)} L/min`} explain={METHOD.flows} />
      <Row label="Velocity" value={v === null ? '?' : `${formatNumber(v)} m/s`} explain={METHOD.velocity} />
      <Row label="Reynolds number" value={re === null || re === undefined ? '?' : `${Math.round(re)} (${flowRegime(re)})`} explain={METHOD.reynolds} />
      <Row label="Pressure drop" value={tube.length === null ? 'set length' : formatPressure(sol.pressureDrop[tube.id])} explain={METHOD.pressure} />
      <Row label="Pressure at end" value={gauge(sol.pressure[tube.id])} explain={METHOD.pressure} />
      <Row label="Residence time" value={tube.length === null ? 'set length' : rt === null ? '?' : `${formatNumber(rt)} s`} explain={METHOD.velocity} />
      <Row label="Inner volume" value={vol === null ? 'set length' : `${formatNumber(vol)} mL`} explain={METHOD.velocity} />
      <Row label="Total dilution" value={formatDilution(sol.conc[tube.id])} explain={METHOD.dilution} />
      <Row label="Number conc." value={conc(sol.number[tube.id], '#/cm³')} explain={METHOD.dilution} />
      <Row label="Mass conc." value={conc(sol.mass[tube.id], 'µg/m³')} explain={METHOD.dilution} />
      {sol.gases.map((g, i) => (
        <Row key={g} label={g} value={conc(sol.gas[tube.id]?.[i], '')} explain={METHOD.dilution} />
      ))}
      <Row label="Time from inlet" value={seconds(sol.time[tube.id])} explain={METHOD.time} />
      <Penetration sizes={sol.sizes} values={sol.tubePen[tube.id]} />
      <p className="hint">
        Penetration is for this tube alone: diffusion, settling, its bends, and the tee branch or step to a smaller diameter where it leaves a
        splitter. Bends are the real ones in the tube, not the corners of the drawn line; half a bend is 45°.
      </p>
    </>
  );
}

function NoteInspector({ note, sol }: { note: Note; sol: Solution }) {
  const st = useStore.getState();
  const box = note.box;
  const role = box?.params ?? {};
  /** Sets or, with null, removes one setting of the box as an inlet or outlet, with the unit it was given in. */
  const setRole = (key: string, value: number | null, unit: string) => {
    const { [key]: _old, ...rest } = role;
    patchBox({ params: value === null ? rest : { ...rest, [key]: value }, units: { ...box?.units, [key]: unit } }, `nr:${note.id}:${key}`);
  };
  const roleField = (key: string, label: string, q: Quantity) => (
    <UnitField
      label={label}
      q={q}
      value={typeof role[key] === 'number' ? (role[key] as number) : null}
      unit={box?.units?.[key]}
      min={0}
      allowEmpty
      placeholder="not set"
      onChange={(v, u) => setRole(key, v, u)}
    />
  );
  const patchBox = (change: Partial<NoteBox>, key?: string) => box && st.patchNote(note.id, { box: { ...box, ...change } }, key);
  const lines = note.text.split('\n');
  /** Size that holds the text, on the 20 px grid. */
  const fit = {
    w: Math.max(BOX_MIN, Math.ceil((Math.max(...lines.map((l) => l.length), 2) * note.size * 0.58 + 24) / 20) * 20),
    h: Math.max(BOX_MIN, Math.ceil((lines.length * note.size * 1.25 + 16) / 20) * 20),
  };
  return (
    <>
      <div className="title">{box ? 'Text box' : 'Text'}</div>
      <div className="sub">Drag it on the drawing to move it.</div>
      <h3>Properties</h3>
      <textarea rows={4} value={note.text} onChange={(e) => st.patchNote(note.id, { text: e.target.value }, `note:${note.id}`)} />
      <Field label="Size">
        <select value={note.size} onChange={(e) => st.patchNote(note.id, { size: Number(e.target.value) })}>
          <option value={10}>Small</option>
          <option value={12}>Normal</option>
          <option value={16}>Heading</option>
          <option value={22}>Title</option>
        </select>
      </Field>
      <label className="check">
        <input
          type="checkbox"
          checked={!!box}
          onChange={(e) =>
            // The box appears around the text, and the text stays where the box was.
            e.target.checked
              ? st.patchNote(note.id, { x: snap(note.x - 10), y: snap(note.y - note.size - 10), box: { ...fit, stroke: '#000000' } })
              : st.update((p) => ({
                  ...p,
                  notes: (p.notes ?? []).map((n) => (n.id === note.id ? { id: n.id, x: n.x + 10, y: n.y + n.size + 10, text: n.text, size: n.size } : n)),
                  tubes: p.tubes.filter((t) => endOn(t.from) !== note.id && endOn(t.to) !== note.id),
                }))
          }
        />
        Box around the text
      </label>
      {box && (
        <>
          <h3>Box</h3>
          <Field label="Width" unit="px">
            <NumInput value={box.w} min={BOX_MIN} step={10} onChange={(v) => v !== null && patchBox({ w: snap(v) }, `nw:${note.id}`)} />
          </Field>
          <Field label="Height" unit="px">
            <NumInput value={box.h} min={BOX_MIN} step={10} onChange={(v) => v !== null && patchBox({ h: snap(v) }, `nh:${note.id}`)} />
          </Field>
          <Field label="Text">
            <select value={box.align ?? 'center'} onChange={(e) => patchBox({ align: e.target.value === 'topleft' ? 'topleft' : undefined })}>
              <option value="center">Centered</option>
              <option value="topleft">Top left</option>
            </select>
          </Field>
          <label className="check">
            <input type="checkbox" checked={!!box.stroke} onChange={(e) => patchBox({ stroke: e.target.checked ? '#000000' : undefined })} />
            Edge
            {box.stroke && <input type="color" className="swatchpick" value={box.stroke} onChange={(e) => patchBox({ stroke: e.target.value }, `ns:${note.id}`)} />}
          </label>
          <Background value={box} undoKey={`bg:${note.id}`} onChange={(bg, key) => patchBox(bg, key)} />
          <label className="check">
            <input type="checkbox" checked={box.ports === true} onChange={(e) => patchBox({ ports: e.target.checked || undefined })} />
            Connection points for tubes
          </label>
          <Field label="Acts as">
            <select
              value={box.role ?? 'open'}
              onChange={(e) => {
                const v = e.target.value;
                const next = v === 'inlet' || v === 'outlet' || v === 'through' ? v : undefined;
                // The settings of one role mean nothing for the other. An inlet or outlet needs its connection points.
                patchBox({ role: next, params: undefined, ...(next ? { ports: true } : {}) });
              }}
            >
              <option value="open">Open end</option>
              <option value="inlet">Inlet (source of the sample)</option>
              <option value="outlet">Outlet</option>
              <option value="through">Pass-through</option>
            </select>
          </Field>
          {box.role === 'through' && (
            <p className="hint">What enters the box through its tubes leaves through the others, like a splitter. The box changes nothing in the sample: no losses, no added time.</p>
          )}
          {!box.role && <p className="hint">An open end takes or gives air by itself. For a part in a line, such as a catalyst between an engine and the instruments, choose Pass-through.</p>}
          {box.role === 'inlet' && (
            <>
              {roleField('number', 'Number conc.', 'number')}
              {roleField('mass', 'Mass conc.', 'mass')}
              <GasRows
                list={gasesOf(role)}
                sol={sol}
                onChange={(list) =>
                  patchBox(
                    { params: { ...Object.fromEntries(Object.entries(role).filter(([k]) => !k.startsWith(GAS_PREFIX))), ...Object.fromEntries(list.map(([n, v]) => [GAS_PREFIX + n, v])) } },
                    `ng:${note.id}`,
                  )
                }
              />
              <p className="hint">The box works like the Inlet component: every tube on it carries sample air with these concentrations.</p>
            </>
          )}
          {box.role === 'outlet' && (
            <>
              {roleField('flow', 'Flow', 'flow')}
              <p className="hint">The box works like the Outlet component. Not set: it takes whatever arrives, and a line from an inlet to it is marked "excess".</p>
            </>
          )}
          <p className="hint">
            Drag the corner at the bottom right to resize the box. A box lies under the drawing, so it can frame a group of components. Its connection points are
            open ends unless the box acts as an inlet or outlet: they set no flow, and a tube takes the flow that the rest of the setup requires.
          </p>
        </>
      )}
      <div className="buttons">
        <button onClick={() => st.copy()}>Copy (Ctrl+C)</button>
        <button onClick={() => st.paste()}>Paste (Ctrl+V)</button>
        <button onClick={() => st.deleteSelected()}>Delete</button>
      </div>
    </>
  );
}

function MultiInspector({ count }: { count: number }) {
  const st = useStore.getState();
  const project = useStore((s) => s.project);
  const multi = useStore((s) => s.multi);
  const types = typeMap(project);
  // Boxes among the selection: instruments, conditioners and other rectangles, and text boxes.
  const boxes = new Set(project.components.filter((c) => multi.includes(c.id) && types.get(c.typeId)?.shape === 'box').map((c) => c.id));
  const textBoxes = new Set((project.notes ?? []).filter((n) => multi.includes(n.id) && n.box).map((n) => n.id));
  const looks: Bg[] = [
    ...project.components.filter((c) => boxes.has(c.id)).map((c) => ({ fill: c.fill, opacity: c.opacity })),
    ...(project.notes ?? []).filter((n) => textBoxes.has(n.id)).map((n) => ({ fill: n.box?.fill, opacity: n.box?.opacity })),
  ];
  // One background for all; null while they differ.
  const same = looks.every((b) => b.fill === looks[0]?.fill && (b.opacity ?? 1) === (looks[0]?.opacity ?? 1));
  const setBg = (bg: Bg, key?: string) =>
    st.update(
      (p) => ({
        ...p,
        components: p.components.map((c) => (boxes.has(c.id) ? { ...c, ...bg } : c)),
        ...(p.notes ? { notes: p.notes.map((n) => (textBoxes.has(n.id) && n.box ? { ...n, box: { ...n.box, ...bg } } : n)) } : {}),
      }),
      key ? { key: `${key}:multi` } : {},
    );
  const total = boxes.size + textBoxes.size;
  // Boxes among the selection that show an icon, and the size of their icons; null while it differs.
  const withIcon = project.components.filter((c) => boxes.has(c.id) && iconOf(c, types.get(c.typeId)!));
  const sizes = new Set(withIcon.map(iconSizeOf));
  const setIconSize = (s: IconSize) =>
    st.update((p) => ({ ...p, components: p.components.map((c) => (withIcon.some((w) => w.id === c.id) ? { ...c, iconSize: s === 'L' ? undefined : s } : c)) }));
  return (
    <>
      <div className="title">{count} items selected</div>
      <div className="sub">Drag one of them to move them all.</div>
      {total > 0 && (
        <>
          <Background value={same ? looks[0] : null} undoKey="bg" onChange={setBg} />
          <p className="hint">The background applies to the {total} selected {total === 1 ? 'box' : 'boxes'}: instruments, conditioners, other rectangles and text boxes.</p>
        </>
      )}
      {withIcon.length > 0 && <IconSizeButtons value={sizes.size === 1 ? [...sizes][0] : null} onChange={setIconSize} />}
      <div className="buttons">
        <button onClick={() => st.copy()}>Copy (Ctrl+C)</button>
        <button onClick={() => st.paste()}>Paste (Ctrl+V)</button>
        <button onClick={() => st.deleteSelected()}>Delete</button>
      </div>
      <p className="hint">Shift-click adds or removes a component, text or text box. Shift-drag on the background selects everything inside the box. Ctrl+A selects all.</p>
    </>
  );
}

/** Checkboxes for the information the drawing shows, under the "Display options" button. */
export function DisplayOptions() {
  const project = useStore((s) => s.project);
  const st = useStore.getState();
  return (
    <>
      {DISPLAY_OPTIONS.map((o) => (
        <label key={o.key} className="check">
          <input
            type="checkbox"
            checked={!project.hide?.includes(o.key) !== !!o.invert}
            onChange={(e) => st.update((p) => ({ ...p, hide: e.target.checked !== !!o.invert ? (p.hide ?? []).filter((k) => k !== o.key) : [...(p.hide ?? []), o.key] }))}
          />
          {o.label}
        </label>
      ))}
      {project.legend && (
        <button className="link" onClick={() => st.update((p) => ({ ...p, legend: undefined }))}>
          Put the tubing legend back under the drawing
        </button>
      )}
      {project.colorLegend && (
        <button className="link" onClick={() => st.update((p) => ({ ...p, colorLegend: undefined }))}>
          Put the color legend back beside the tubing legend
        </button>
      )}
    </>
  );
}

/** Names for the backgrounds in use; a named background shows in the color legend on the drawing. */
function ColorLegendEditor() {
  const project = useStore((s) => s.project);
  const st = useStore.getState();
  const swatches = swatchesInUse(project);
  const names = project.colorNames ?? {};
  const setName = (key: string, name: string) =>
    st.update(
      (p) => {
        const { [key]: _old, ...rest } = p.colorNames ?? {};
        return { ...p, colorNames: name ? { ...rest, [key]: name } : rest };
      },
      { key: `cn:${key}` },
    );
  return (
    <>
      <h3>Color legend</h3>
      {swatches.length === 0 ? (
        <p className="hint">Give boxes or text boxes a background, for example one color per institute. Each color then gets a name here for the legend on the drawing.</p>
      ) : (
        <>
          <Field label="Title">
            <input
              value={project.colorTitle ?? ''}
              placeholder="None, or for example Provided by"
              onChange={(e) => st.update((p) => ({ ...p, colorTitle: e.target.value || undefined }), { key: 'ctitle' })}
            />
          </Field>
          {swatches.map((sw) => (
            <div key={sw.key} className="material">
              <span className="colorchip" style={{ background: sw.key }} />
              <input value={names[sw.key] ?? ''} placeholder="Name for the legend" onChange={(e) => setName(sw.key, e.target.value)} />
            </div>
          ))}
          <p className="hint">Colors with a name show in the legend on the drawing.</p>
        </>
      )}
    </>
  );
}

function MaterialsEditor({ sizes }: { sizes: number[] }) {
  const project = useStore((s) => s.project);
  const st = useStore.getState();
  const sizeUnit = unitOf('size', project.units?.lossSizes).id;
  const shownSizes = (unit: string) => sizes.map((d) => fromBase('size', unit, d));
  const patch = (id: string, change: Partial<Material>) =>
    st.update((p) => ({ ...p, materials: p.materials.map((m) => (m.id === id ? { ...m, ...change } : m)) }), { key: `mat:${id}` });
  return (
    <>
      <div className="title">Setup</div>
      <div className="sub">Select a component or tube to edit it.</div>
      <h3>Tubing materials</h3>
      {project.materials.map((m) => {
        const used = project.tubes.some((t) => t.materialId === m.id);
        return (
          <div key={m.id} className="material">
            <input type="color" value={m.color} onChange={(e) => patch(m.id, { color: e.target.value })} />
            <input value={m.name} onChange={(e) => patch(m.id, { name: e.target.value })} />
            <button
              className="mini"
              disabled={used || project.materials.length <= 1}
              title={used ? 'In use' : 'Remove'}
              onClick={() => st.update((p) => ({ ...p, materials: p.materials.filter((x) => x.id !== m.id) }))}
            >
              ×
            </button>
          </div>
        );
      })}
      <button
        className="link"
        onClick={() =>
          st.update((p) => ({
            ...p,
            materials: [...p.materials, { id: uid(), name: 'New material', color: '#3b82f6', dash: DASH_PRESETS[p.materials.length % DASH_PRESETS.length] }],
          }))
        }
      >
        + Add material
      </button>
      <ColorLegendEditor />
      <h3>Particle losses</h3>
      <label className="field withunit">
        <span>Sizes</span>
        <input
          key={`${sizes.join()} ${sizeUnit}`}
          defaultValue={shownSizes(sizeUnit).join(', ')}
          onBlur={(e) => {
            const list = e.target.value.split(/[,;\s]+/).map(Number).filter((d) => Number.isFinite(d) && d > 0).slice(0, 6).map((d) => toBase('size', sizeUnit, d));
            if (list.join() !== sizes.join()) st.update((p) => ({ ...p, lossSizes: list }));
          }}
        />
        {/* As in the other fields, the numbers stay and are read in the new unit. */}
        <UnitSelect
          units={UNITS.size.map((u) => u.id)}
          value={sizeUnit}
          onChange={(u) => st.update((p) => ({ ...p, lossSizes: shownSizes(sizeUnit).map((d) => toBase('size', u, d)), units: { ...p.units, lossSizes: u } }))}
        />
      </label>
      <p className="hint">
        Tubing losses are calculated for these particle sizes and shown for each tube and instrument.{' '}
        <button type="button" className="link inline" onClick={() => st.showMethods(METHOD.penetration)}>
          How the losses are calculated
        </button>
      </p>
      <button type="button" className="link" onClick={() => st.showMethods('')}>
        How the results are calculated
      </button>
    </>
  );
}

export function Inspector({ sol }: { sol: Solution }) {
  const project = useStore((s) => s.project);
  const selection = useStore((s) => s.selection);
  const comp = selection?.kind === 'component' ? project.components.find((c) => c.id === selection.id) : undefined;
  const type = comp && typeMap(project).get(comp.typeId);
  const tube = selection?.kind === 'tube' ? project.tubes.find((t) => t.id === selection.id) : undefined;
  const note = selection?.kind === 'note' ? project.notes?.find((n) => n.id === selection.id) : undefined;
  const multi = useStore((s) => s.multi);

  return (
    <aside className="panel inspector" data-tour="inspector">
      {multi.length > 1 ? (
        <MultiInspector count={multi.length} />
      ) : comp && type ? (
        <ComponentInspector comp={comp} type={type} sol={sol} />
      ) : tube ? (
        <TubeInspector tube={tube} sol={sol} />
      ) : note ? (
        <NoteInspector note={note} sol={sol} />
      ) : (
        <MaterialsEditor sizes={sol.sizes} />
      )}
      {sol.warnings.length > 0 && (
        <>
          <h3>Warnings</h3>
          {sol.warnings.map((w, i) => (
            <div
              key={i}
              className="warning"
              onClick={() => {
                // A warning can name a text box that acts as an inlet or outlet.
                if (w.componentId) useStore.getState().select({ kind: project.notes?.some((n) => n.id === w.componentId) ? 'note' : 'component', id: w.componentId });
                else if (w.tubeId) useStore.getState().select({ kind: 'tube', id: w.tubeId });
              }}
            >
              {w.message}
            </div>
          ))}
        </>
      )}
    </aside>
  );
}
