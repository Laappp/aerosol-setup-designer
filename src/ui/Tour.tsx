import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { clusters, placeCard, type Rect } from './tourLayout';

type Art = 'drag' | 'connect' | 'bend' | 'detach';

interface TourStep {
  topic?: string;
  title: string;
  text: ReactNode;
  /** Names in the data-tour attributes of the areas to highlight; all elements with one of the names count. None = no highlight. */
  target?: string[];
  art?: Art;
}

const STEPS: TourStep[] = [
  {
    title: 'Welcome to Aerosol Setup Designer',
    text: (
      <>
        Draw a sampling setup from the inlet to the instruments. The app solves the flows as you draw and shows the dilution, the expected
        concentrations, the residence times and the particle losses.
        <br />
        <br />
        This short guide shows where things are. Use Next and Back or the arrow keys; Esc closes it. The <b>?</b> button at the top right opens it again.
      </>
    ),
  },
  {
    topic: 'Basics',
    title: 'Component list',
    target: ['palette'],
    art: 'drag',
    text: (
      <>
        Instruments by maker, conditioners, diluters and flow parts. Type in the search box or open a group, then <b>drag a component onto the canvas</b>.
        “+ Custom instrument…” at the end of the list adds one of your own, which this browser keeps for every setup.
      </>
    ),
  },
  {
    topic: 'Basics',
    title: 'Connect with tubes',
    target: ['canvas'],
    art: 'connect',
    text: (
      <>
        Every free port shows a small circle. <b>Drag from one circle to a port of another component</b> to add a tube. Drag the background to pan,
        use the mouse wheel to zoom, and Shift-drag to select several components.
      </>
    ),
  },
  {
    topic: 'Basics',
    title: 'Edit what you select',
    target: ['inspector'],
    text: (
      <>
        Click a component or a tube to see its settings here: flows, sizes, tube length and diameter. <b>Pick the unit of each value</b> from the
        list beside it. With nothing selected, this panel holds the tubing materials and the particle sizes for the loss calculation.
      </>
    ),
  },
  {
    topic: 'Basics',
    title: 'Keys',
    target: ['canvas'],
    text: (
      <table className="tour-keys">
        <tbody>
          <tr>
            <td><kbd>R</kbd> / <kbd>M</kbd></td>
            <td>rotate / mirror the selected component</td>
          </tr>
          <tr>
            <td><kbd>Delete</kbd></td>
            <td>remove what is selected</td>
          </tr>
          <tr>
            <td><kbd>Ctrl</kbd>+<kbd>C</kbd> / <kbd>V</kbd></td>
            <td>copy / paste</td>
          </tr>
          <tr>
            <td><kbd>Ctrl</kbd>+<kbd>Z</kbd> / <kbd>Y</kbd></td>
            <td>undo / redo</td>
          </tr>
          <tr>
            <td><kbd>Ctrl</kbd>+<kbd>A</kbd></td>
            <td>select all</td>
          </tr>
          <tr>
            <td><kbd>Ctrl</kbd>+<kbd>S</kbd></td>
            <td>save</td>
          </tr>
        </tbody>
      </table>
    ),
  },
  {
    topic: 'Editing tubes',
    title: 'Shape a tube',
    target: ['canvas'],
    art: 'bend',
    text: (
      <>
        <b>Double-click a tube</b> to add a bend point, then drag it. Double-click a bend point to remove it. Drag a middle section of a tube
        sideways, and drag its text to move it.
      </>
    ),
  },
  {
    topic: 'Editing tubes',
    title: 'Swap an instrument',
    target: ['canvas'],
    art: 'detach',
    text: (
      <>
        Select the tube, <b>drag its end off the port</b> and drop it anywhere: it stays as a loose end with a red ring. Delete the old instrument,
        place the new one and drop the loose end on its port. Length, material and bends stay.
      </>
    ),
  },
  {
    topic: 'Results',
    title: 'Flows and warnings',
    target: ['status', 'inspector'],
    text: (
      <>
        The flows are solved after every change and shown on the tubes. The toolbar says how many warnings there are; <b>the list is at the bottom
        of this panel</b>. Click a warning to select the part it names. The small <b>i</b> beside a calculated value shows how it is calculated.
      </>
    ),
  },
  {
    topic: 'Results',
    title: 'Tubing table',
    target: ['table'],
    text: (
      <>
        One row per tube: flow, velocity, Reynolds number, pressure drop, residence time and total dilution. Click a row to select the tube, and
        the title to fold the table away. The buttons <b>export the tubing and the instruments as CSV</b>.
      </>
    ),
  },
  {
    topic: 'Files and output',
    title: 'Save your work',
    target: ['file'],
    text: (
      <>
        Open and Save use <b>setup files (.json)</b> that you keep where you like. In Chrome and Edge, Autosave writes each change to the file.
        Unsaved work is also kept in this browser, so it can be restored after a reload. Example loads a demo setup.
      </>
    ),
  },
  {
    topic: 'Files and output',
    title: 'Choose the look',
    target: ['view'],
    text: (
      <>
        Theme switches between the working colours and black line art for publications. Tubes draws square or rounded corners.{' '}
        <b>Display options</b> choose what the drawing shows: tube IDs, flows, lengths, utility lines and more.
      </>
    ),
  },
  {
    topic: 'Files and output',
    title: 'Export the drawing',
    target: ['export'],
    text: <>Export SVG and Export PNG save the drawing for a report or a paper, without the editing marks.</>,
  },
  {
    title: 'That’s it',
    target: ['help'],
    text: (
      <>
        Load the <b>Example</b> setup to try things out on. This guide opens again from the <b>?</b> button.
      </>
    ),
  },
];

/** Room around a highlighted area. */
const PAD = 6;

/**
 * The areas to highlight on screen: the elements with the step's names, ignoring hidden ones.
 * A toolbar that wraps can put one group of buttons on two rows; each row is then an area of its own.
 */
function measure(names: string[] | undefined): Rect[] {
  if (!names) return [];
  const rects: Rect[] = [];
  for (const name of names)
    document.querySelectorAll(`[data-tour="${name}"]`).forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) rects.push({ x: r.left, y: r.top, w: r.width, h: r.height });
    });
  // Kept inside the window, so the outline shows on every side.
  return clusters(rects).map((u) => {
    const x = Math.max(0, u.x - PAD);
    const y = Math.max(0, u.y - PAD);
    return { x, y, w: Math.min(window.innerWidth, u.x + u.w + PAD) - x, h: Math.min(window.innerHeight, u.y + u.h + PAD) - y };
  });
}

/** A guided tour over the real screen: each step dims the app except one area and explains it in a card beside it. */
export function Tour({ onClose }: { onClose: () => void }) {
  const [index, setIndex] = useState(0);
  const step = STEPS[index];
  const last = index === STEPS.length - 1;
  const cardRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const [holes, setHoles] = useState<Rect[]>([]);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  /** Changes when the window is resized, so the areas are measured again. */
  const [size, setSize] = useState(0);

  const next = () => (last ? onClose() : setIndex((i) => i + 1));
  const back = () => setIndex((i) => Math.max(0, i - 1));

  useLayoutEffect(() => {
    const found = measure(step.target);
    // The card goes beside the largest area.
    const target = found.length ? found.reduce((a, b) => (b.w * b.h > a.w * a.h ? b : a)) : null;
    const card = cardRef.current?.getBoundingClientRect();
    setHoles(found);
    if (card) setPos(placeCard(target, { w: card.width, h: card.height }, { w: window.innerWidth, h: window.innerHeight }));
  }, [step, size]);

  useEffect(() => {
    const onResize = () => setSize((n) => n + 1);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => nextRef.current?.focus(), [index]);

  // While the guide is open the keys belong to it, so Delete, R or M never change the drawing behind it.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      e.stopPropagation();
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight' || e.key === 'Enter') {
        // Enter would also press the focused button.
        e.preventDefault();
        next();
      } else if (e.key === 'ArrowLeft') back();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  });

  return (
    <div className="tour">
      {/* The app is dimmed except the highlighted areas, which are cut out of the shade. */}
      <svg className="tour-shade" aria-hidden="true">
        <defs>
          <mask id="tour-mask">
            <rect width="100%" height="100%" fill="#ffffff" />
            {holes.map((h, i) => (
              <rect key={i} x={h.x} y={h.y} width={h.w} height={h.h} rx={8} fill="#000000" />
            ))}
          </mask>
        </defs>
        <rect width="100%" height="100%" fill="rgba(15, 23, 42, 0.55)" mask="url(#tour-mask)" />
        {holes.map((h, i) => (
          <rect key={i} x={h.x} y={h.y} width={h.w} height={h.h} rx={8} fill="none" stroke={ACCENT} strokeWidth={2} />
        ))}
      </svg>
      <div
        ref={cardRef}
        className="tour-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        style={pos ? { left: pos.x, top: pos.y } : { visibility: 'hidden' }}
      >
        {step.topic && <div className="tour-topic">{step.topic}</div>}
        <div className="title" id="tour-title">
          {step.title}
        </div>
        {step.art && <TourArt art={step.art} />}
        <div className="tour-text" aria-live="polite">
          {step.text}
        </div>
        <div className="tour-nav">
          <button type="button" className="link" onClick={onClose}>
            {last ? 'Close' : 'Skip'}
          </button>
          <span className="tour-count">
            {index + 1} / {STEPS.length}
          </span>
          <button type="button" disabled={index === 0} onClick={back}>
            Back
          </button>
          <button type="button" className="primary" ref={nextRef} onClick={next}>
            {last ? 'Done' : 'Next'}
          </button>
        </div>
      </div>
    </div>
  );
}

const ACCENT = '#2563eb';
const INK = '#1c2430';
const TUBE = '#7a8798';

/** Mouse pointer with its tip at x, y. */
const Cursor = ({ x, y }: { x: number; y: number }) => (
  <path d={`M${x} ${y}l0 13l3.5-3.2l2.4 5.2l2-0.9l-2.4-5.1l4.7-0.4z`} fill="#ffffff" stroke={INK} strokeWidth={1} strokeLinejoin="round" />
);

const Box = ({ x, y, w = 50, h = 26, label, dim = false }: { x: number; y: number; w?: number; h?: number; label: string; dim?: boolean }) => (
  <g opacity={dim ? 0.3 : 1}>
    <rect x={x} y={y} width={w} height={h} fill="#ffffff" stroke={INK} strokeWidth={1.2} />
    <text x={x + w / 2} y={y + h / 2 + 3.5} textAnchor="middle" fontSize={10} fontWeight="bold" fill={INK}>
      {label}
    </text>
  </g>
);

const Port = ({ x, y }: { x: number; y: number }) => <circle cx={x} cy={y} r={3.5} fill="#ffffff" stroke={ACCENT} strokeWidth={1.3} />;

/**
 * A small sketch of a gesture in three frames that follow each other: f1, f2, f3.
 * With reduced motion only the last frame shows.
 */
function TourArt({ art }: { art: Art }) {
  return (
    <svg className="tour-art" viewBox="0 0 260 80" aria-hidden="true" fontFamily="Arial, Helvetica, sans-serif">
      {art === 'drag' && (
        <>
          <rect x={4} y={6} width={58} height={68} rx={3} fill="#f4f5f7" stroke="#d9dde3" />
          {[0, 1, 2].map((i) => (
            <rect key={i} x={10} y={14 + i * 18} width={46} height={12} rx={2} fill="#ffffff" stroke="#d9dde3" />
          ))}
          <rect x={72} y={6} width={184} height={68} rx={3} fill="none" stroke="#d9dde3" strokeDasharray="4 3" />
          <g className="f1">
            <rect x={10} y={32} width={46} height={12} rx={2} fill="#e6eefc" stroke={ACCENT} />
            <Cursor x={38} y={38} />
          </g>
          <g className="f2">
            <rect x={110} y={30} width={50} height={20} fill="none" stroke={ACCENT} strokeDasharray="3 2" />
            <Cursor x={136} y={40} />
          </g>
          <g className="f3">
            <Box x={150} y={27} label="CPC" />
            <Port x={150} y={40} />
          </g>
        </>
      )}
      {art === 'connect' && (
        <>
          <Box x={20} y={27} label="Inlet" />
          <Box x={190} y={27} label="CPC" />
          <g className="f1">
            <Port x={70} y={40} />
            <Port x={190} y={40} />
            <Cursor x={71} y={41} />
          </g>
          <g className="f2">
            <Port x={190} y={40} />
            <line x1={70} y1={40} x2={140} y2={44} stroke={ACCENT} strokeWidth={2} strokeDasharray="5 4" />
            <Cursor x={140} y={44} />
          </g>
          <g className="f3">
            <line x1={70} y1={40} x2={190} y2={40} stroke={TUBE} strokeWidth={3} />
            <path d="M126 35.5L136 40L126 44.5Z" fill={TUBE} />
            <Cursor x={196} y={46} />
          </g>
        </>
      )}
      {art === 'bend' && (
        <>
          <Box x={8} y={10} label="Inlet" />
          <Box x={202} y={44} label="CPC" />
          <g className="f1">
            <path d="M58 23H130V57H202" fill="none" stroke={TUBE} strokeWidth={3} />
            <Cursor x={130} y={40} />
          </g>
          <g className="f2">
            <path d="M58 23H130V57H202" fill="none" stroke={TUBE} strokeWidth={3} />
            <circle cx={130} cy={40} r={9} fill="none" stroke={ACCENT} strokeWidth={1.2} />
            <circle cx={130} cy={40} r={14} fill="none" stroke={ACCENT} strokeWidth={0.8} opacity={0.6} />
            <rect x={125} y={35} width={10} height={10} fill="#ffffff" stroke={ACCENT} strokeWidth={1.5} />
          </g>
          <g className="f3">
            <path d="M58 23H175V57H202" fill="none" stroke={TUBE} strokeWidth={3} />
            <rect x={170} y={35} width={10} height={10} fill="#ffffff" stroke={ACCENT} strokeWidth={1.5} />
            <Cursor x={176} y={41} />
          </g>
        </>
      )}
      {art === 'detach' && (
        <>
          <Box x={8} y={27} label="Inlet" />
          <g className="f1">
            <Box x={130} y={27} label="Old" />
            <line x1={58} y1={40} x2={130} y2={40} stroke={TUBE} strokeWidth={3} />
            <circle cx={130} cy={40} r={4.5} fill={ACCENT} stroke="#ffffff" strokeWidth={1.3} />
            <Cursor x={131} y={41} />
          </g>
          <g className="f2">
            <Box x={130} y={27} label="Old" dim />
            <path d="M58 40H100V66H116" fill="none" stroke={TUBE} strokeWidth={3} />
            <circle cx={116} cy={66} r={4.5} fill="#ffffff" stroke="#dc2626" strokeWidth={1.5} />
          </g>
          <g className="f3">
            <Box x={190} y={27} label="New" />
            <line x1={58} y1={40} x2={190} y2={40} stroke={TUBE} strokeWidth={3} />
            <Cursor x={194} y={44} />
          </g>
        </>
      )}
    </svg>
  );
}
