import type { ComponentInstance, ComponentType } from '../model/types';
import { boxSize, portGeom, size } from '../model/geometry';
import { overWhite } from '../model/colors';
import { ICON_HEIGHTS, ICON_IN, ICON_ROOM, iconBox, iconOf, iconSizeOf } from '../library/icons';
import { formatIn, fromBase, unitLabel, type Quantity } from '../model/units';
import { GAS_PREFIX, ejector, formatConc, formatDilution, formatNumber, type Solution } from '../solver/solve';
import { ACCENT, FONT, type Theme } from './theme';

/** Id of the filter that draws icons in grays, defined in the canvas. */
export const ICON_GRAY = 'icon-gray';
const STROKE = '#000000';
const SW = 1.4;

/** Line art for one component type, drawn around the origin in its unrotated orientation. */
function Shape({ comp, type, sol, alert, noFill }: { comp: ComponentInstance; type: ComponentType; sol: Solution; alert: boolean; noFill?: boolean }) {
  const common = { fill: '#ffffff', stroke: STROKE, strokeWidth: SW, strokeLinejoin: 'round' as const };
  switch (type.shape) {
    case 'box': {
      // Arrowheads just inside the box show which way air passes through.
      const through = type.behavior === 'mfc' || type.behavior === 'dma' || type.behavior === 'psm';
      const { w, h } = boxSize(comp, type);
      return (
        <g>
          <rect x={-w / 2} y={-h / 2} width={w} height={h} {...common} {...(comp.fill && !noFill ? { fill: overWhite(comp.fill, comp.opacity ?? 1) ?? comp.fill } : {})} {...(alert ? { fill: '#fee2e2', stroke: '#dc2626' } : {})} />
          {through &&
            ['in', 'out'].map((id) => {
              const g = portGeom(comp, type, id);
              if (!g) return null;
              const s = id === 'in' ? -1 : 1;
              const angle = (Math.atan2(g.dy * s, g.dx * s) * 180) / Math.PI;
              return <path key={id} d="M-4 -4.5L4 0L-4 4.5Z" fill={STROKE} transform={`translate(${g.hx - comp.x - g.dx * 6} ${g.hy - comp.y - g.dy * 6}) rotate(${angle})`} />;
            })}
        </g>
      );
    }
    case 'dot':
      return <circle r={5} fill={STROKE} />;
    case 'inlet':
      return <path d="M-20 -20L20 0L-20 20Z" {...common} />;
    case 'vent':
      return (
        <g {...common}>
          <path d="M-20 0H8" />
          <path d="M8 -7L20 0L8 7Z" />
        </g>
      );
    case 'pump':
      return (
        <g {...common}>
          <circle r={20} />
          <path d="M-10 -17.3L20 0L-10 17.3" fill="none" />
        </g>
      );
    case 'valve':
      return (
        <g {...common}>
          <path d="M-20 0H-14M14 0H20" />
          <path d="M-14 -9L14 9V-9L-14 9Z" fill={comp.params.open === false ? STROKE : '#ffffff'} />
        </g>
      );
    case 'valve3': {
      const closed = comp.params.position === 'b' ? 'a' : 'b';
      return (
        <g {...common}>
          <path d="M-20 0H-14M14 0H20M0 14V20" />
          <path d="M-14 -9L0 0L-14 9Z" fill={closed === 'a' ? STROKE : '#ffffff'} />
          <path d="M14 -9L0 0L14 9Z" fill={closed === 'b' ? STROKE : '#ffffff'} />
          <path d="M-9 14L0 0L9 14Z" />
        </g>
      );
    }
    case 'filter': {
      // Arrowheads on both stubs follow the solved flow direction.
      const a = sol.portFlow[`${comp.id}:a`] ?? 0;
      const b = sol.portFlow[`${comp.id}:b`] ?? 0;
      const dir = a > 1e-9 || b < -1e-9 ? 1 : b > 1e-9 || a < -1e-9 ? -1 : 0;
      return (
        <g {...common}>
          <path d="M-30 0H-20M20 0H30" />
          <rect x={-20} y={-13} width={40} height={26} />
          <path d="M-10 -13V13M0 -13V13M10 -13V13" strokeWidth={1} />
          {dir !== 0 && <path d="M-30 -5L-21 0L-30 5ZM21 -5L30 0L21 5Z" fill={STROKE} stroke="none" transform={`scale(${dir} 1)`} />}
        </g>
      );
    }
    case 'tee':
      return (
        <g {...common}>
          <path d="M-20 0H20M0 0V-20" strokeWidth={2.5} />
          <circle r={3} fill={STROKE} />
        </g>
      );
    case 'flowSplitter':
      return (
        <g {...common}>
          <path d="M-30 0H-22M22 -30H30M22 -10H30M22 10H30M22 30H30" />
          <path d="M-22 -8L22 -36V36L-22 8Z" />
          <path d="M-22 0L22 -30M-22 0L22 -10M-22 0L22 10M-22 0L22 30" strokeWidth={0.8} />
        </g>
      );
    case 'porous':
      // A tube with a porous wall inside a casing: the dilution air enters the casing and passes through the wall.
      return (
        <g {...common}>
          <path d="M0 -14V-30" />
          <path d="M-4 -24L0 -16L4 -24Z" fill={STROKE} stroke="none" />
          <rect x={-40} y={-14} width={80} height={28} />
          <path d="M-40 -6H40M-40 6H40" strokeDasharray="3 3" />
          <path d="M-36 -4L-29 0L-36 4ZM29 -4L36 0L29 4Z" fill={STROKE} stroke="none" />
        </g>
      );
    case 'diluter': {
      // Stems to the ports on the top side, each with an arrowhead: dilution air goes in, excess comes out.
      const stem = (id: string) => {
        const port = type.ports.find((q) => q.id === id);
        if (!port) return null;
        const x = (port.offset - 0.5) * type.width;
        const head = id === 'dil' ? `M${x - 4} -24L${x} -16L${x + 4} -24Z` : `M${x - 4} -19L${x} -27L${x + 4} -19Z`;
        return (
          <g key={id}>
            <path d={`M${x} -5V-30`} />
            <path d={head} fill={STROKE} stroke="none" />
          </g>
        );
      };
      return (
        <g {...common}>
          {/* No dilution air stem on a fixed-ratio diluter, unless a line is still attached. */}
          {(comp.params.mode !== 'ratio' || comp.params.needsAir === true || `${comp.id}:dil` in sol.portFlow) && stem('dil')}
          {stem('excess')}
          <path d="M-40 -14L-12 -5H12L40 -14V14L12 5H-12L-40 14Z" />
          {/* Arrowheads inside the two cones: sample in on the left, diluted sample out on the right. */}
          <path d="M-36 -4.5L-28 0L-36 4.5ZM28 -4.5L36 0L28 4.5Z" fill={STROKE} stroke="none" />
        </g>
      );
    }
  }
}

/** Second text line: the setting or result that matters for this component. */
function subText(comp: ComponentInstance, type: ComponentType, sol: Solution, theme: Theme): string | null {
  const p = comp.params;
  const pub = theme.name === 'publication';
  /** A setting in the unit the user chose for it. */
  const shown = (key: string, q: Quantity, v: unknown, format?: (x: number) => string) => formatIn(q, comp.units?.[key], typeof v === 'number' ? v : 0, pub, format);
  // 300 mL/min rather than 300.0 mL/min; small flows keep two decimals.
  const flow = (v: unknown) => shown('flow', 'flow', v, (x) => (Math.abs(x) >= 100 ? String(+x.toFixed(1)) : formatNumber(x)));
  switch (type.behavior) {
    case 'inlet':
      if (typeof p.number === 'number') return shown('number', 'number', p.number, formatConc);
      return typeof p.mass === 'number' ? shown('mass', 'mass', p.mass, formatConc) : null;
    case 'instrument':
    case 'psm':
      return flow(p.flow);
    case 'mfc':
      // The set point is shown as it is read on the controller.
      return `${formatNumber(typeof p.flow === 'number' ? p.flow : 0)} ${p.unit === 'SLPM' || p.unit === 'SCCM' ? p.unit : unitLabel('flow', String(p.unit ?? ''), pub)}`;
    case 'vent':
      return typeof p.flow === 'number' ? flow(p.flow) : null;
    case 'pump':
      return p.fixed === true ? flow(p.flow) : null;
    case 'dma': {
      // Sample conditioning: show the one setting that matters.
      const v = (key: string) => p[key] ?? type.params[key];
      if (type.params.generator === true) {
        const gas = Object.keys(p).find((k) => k.startsWith(GAS_PREFIX));
        const m = gas && /^(.*) \((.*)\)$/.exec(gas.slice(GAS_PREFIX.length));
        return gas && m ? `${m[1]} ${formatConc(Number(p[gas]))} ${m[2]}` : null;
      }
      if (typeof v('cut') === 'number') return `d50 ${shown('cut', 'cut', v('cut'), plain)}`;
      if (typeof v('temp') === 'number') return shown('temp', 'temp', v('temp'), plain);
      if (typeof v('time') === 'number') return shown('time', 'time', v('time'), plain);
      // A volume is shown in L unless another unit was chosen for it.
      return type.category === 'Conditioning' && Number(v('volume')) > 0
        ? formatIn('volume', comp.units?.volume ?? 'L', Number(v('volume')), pub, formatNumber)
        : null;
    }
    case 'valve':
      return p.open === false ? 'closed' : null;
    case 'diluter': {
      if (type.params.bridge === true) return `1 : ${p.ratio}`;
      const s = sol.portFlow[`${comp.id}:in`];
      if (p.needsAir === true) {
        // An ejector: its calibrated ratio, or with an MFC on its dilution air the ratio of the flows.
        const e = ejector(comp, type);
        const d = sol.portFlow[`${comp.id}:dil`];
        if (e.air === 'orifice') return `1 : ${e.ratio}`;
        return typeof s === 'number' && typeof d === 'number' && s > 1e-9 ? `1 : ${formatDilution(s / (s + d))}` : null;
      }
      const o = sol.portFlow[`${comp.id}:out`];
      if (typeof s === 'number' && typeof o === 'number' && s > 1e-9) return `1 : ${formatDilution(s / -o)}`;
      return p.mode === 'ratio' ? `1 : ${p.ratio}` : null;
    }
    default:
      return null;
  }
}

/** A number as it was set: without the noise of a unit conversion, and without padding zeros. */
const plain = (x: number) => String(+x.toPrecision(6));

/** Size line of an instrument: the cut-off of a CPC, or the size or size range of a DMA, SMPS or PSM. Each size is in the unit chosen for it. */
function sizeText(comp: ComponentInstance, type: ComponentType): string | null {
  const v = (key: string) => Number(comp.params[key] ?? type.params[key]);
  const shown = (key: string) => formatIn('size', comp.units?.[key], v(key), false, plain);
  const number = (key: string) => plain(fromBase('size', comp.units?.[key], v(key)));
  if (type.kind === 'cpc') return typeof (comp.params.cutoff ?? type.params.cutoff) === 'number' ? `d50 ${shown('cutoff')}` : null;
  if (!type.kind) return null;
  if ((comp.params.sizeMode ?? type.params.sizeMode) === 'fixed') return shown('size');
  // One unit for the range when both ends have it: 10–800 nm, else 10 nm–1 µm.
  const lo = unitLabel('size', comp.units?.sizeMin);
  const hi = unitLabel('size', comp.units?.sizeMax);
  return lo === hi ? `${number('sizeMin')}–${number('sizeMax')} ${hi}` : `${shown('sizeMin')}–${shown('sizeMax')}`;
}

export function ComponentSymbol({
  comp,
  type,
  sol,
  theme,
  alert = false,
  hide,
  onLabelDown,
}: {
  /** Kinds of text lines to leave out; see DISPLAY_OPTIONS. */
  hide?: Set<string>;
  comp: ComponentInstance;
  type: ComponentType;
  sol: Solution;
  theme: Theme;
  /** Draws a box in red. */
  alert?: boolean;
  /** Pointer press on the text under a symbol, which the user can drag. */
  onLabelDown?: (e: React.PointerEvent) => void;
}) {
  const { h } = size(comp, type);
  const sub = subText(comp, type, sol, theme);
  const isBox = type.shape === 'box';
  const showName = type.shape !== 'dot';

  let dilution: string | null = null;
  if (type.behavior === 'instrument' && comp.id in sol.instrumentConc) {
    const c = sol.instrumentConc[comp.id];
    if (c !== null) {
      const text = formatDilution(c);
      dilution = text === 'clean air' ? text : theme.name === 'publication' ? `DR = ${text}` : `DR ${text}`;
    }
  }

  const lines: { text: string; kind: 'name' | 'sub' | 'dr' }[] = [];
  if (showName) lines.push({ text: comp.label || type.name, kind: 'name' });
  const shows = (key: string) => !hide?.has(key);
  if (!shows('model')) {
    // make and model switched off
  } else if (type.kind === 'smps') {
    lines.push({ text: `DMA: ${comp.params.dma ?? type.params.dma}`, kind: 'sub' }, { text: `CPC: ${comp.params.cpc ?? type.params.cpc}`, kind: 'sub' });
  } else if (type.category === 'Instruments' && comp.label && comp.label !== type.name) {
    // An instrument with a nickname still shows its make and model.
    lines.push({ text: type.name, kind: 'sub' });
  }
  if (sub && shows('compFlow')) lines.push({ text: sub, kind: 'sub' });
  const sizeLine = sizeText(comp, type);
  if (sizeLine && shows('size')) lines.push({ text: sizeLine, kind: 'sub' });
  if (dilution && shows('dr')) lines.push({ text: dilution, kind: 'dr' });

  // The icon sits on the middle of the top edge, half outside; the text moves down to clear it.
  const icon = shows('icons') ? iconOf(comp, type) : undefined;
  const iconDim = icon ? iconBox(icon, size(comp, type).w, ICON_HEIGHTS[iconSizeOf(comp)]) : { w: 0, h: 0 };

  const lineHeight = 13;
  const firstY = isBox ? -((lines.length - 1) * lineHeight) / 2 + 4 + (icon ? ICON_ROOM / 2 : 0) : h / 2 + 14;

  return (
    <g transform={`translate(${comp.x} ${comp.y})`}>
      <g transform={isBox ? undefined : `rotate(${comp.rotation})${comp.flip ? ' scale(1 -1)' : ''}`}>
        <Shape comp={comp} type={type} sol={sol} alert={alert} noFill={hide?.has('boxColors')} />
      </g>
      {icon && (
        // In black and white the icon is drawn in grays (filter in Canvas).
        <g filter={hide?.has('boxColors') ? `url(#${ICON_GRAY})` : undefined}>
          <svg x={-iconDim.w / 2} y={-h / 2 + ICON_IN - iconDim.h} width={iconDim.w} height={iconDim.h} viewBox={icon.viewBox} overflow="visible" dangerouslySetInnerHTML={{ __html: icon.body }} />
        </g>
      )}
      <g transform={isBox ? undefined : `translate(${comp.labelOffset?.dx ?? 0} ${comp.labelOffset?.dy ?? 0})`} onPointerDown={isBox ? undefined : onLabelDown}>
      {lines.map((l, i) => (
        <text
          key={i}
          x={0}
          y={firstY + i * lineHeight}
          textAnchor="middle"
          fontFamily={FONT}
          fontSize={l.kind === 'name' ? 12 : 10}
          fontWeight={l.kind === 'name' || (l.kind === 'dr' && theme.name === 'working') ? 'bold' : 'normal'}
          fontStyle={l.kind === 'dr' && theme.name === 'publication' ? 'italic' : 'normal'}
          fill={l.kind === 'dr' && theme.name === 'working' ? ACCENT : '#000000'}
        >
          {l.text}
        </text>
      ))}
      </g>
    </g>
  );
}
