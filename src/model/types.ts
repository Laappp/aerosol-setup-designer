export type Side = 'left' | 'right' | 'top' | 'bottom';

/** Selects the flow and dilution rule the solvers apply to a component. */
export type Behavior =
  | 'inlet'
  | 'vent'
  | 'cleanSource'
  | 'instrument'
  | 'pump'
  | 'mfc'
  | 'junction'
  | 'flowSplitter'
  | 'dma'
  | 'psm'
  | 'valve'
  | 'valve3'
  | 'filter'
  | 'diluter'
  /** A place where air enters or leaves without a rule of its own: a port of a text box, or a utility port of an instrument. */
  | 'boundary';

export type Shape = 'box' | 'dot' | 'inlet' | 'vent' | 'pump' | 'valve' | 'valve3' | 'filter' | 'diluter' | 'porous' | 'flowSplitter' | 'tee';

export interface PortDef {
  /** Port ids are fixed per behavior; the solver looks them up by name. */
  id: string;
  side: Side;
  /** Position along the side, 0..1. */
  offset: number;
  /**
   * A port for planning the setup, shown only while utility ports are switched on: vacuum, compressed air,
   * or the exhaust of an instrument. Vacuum and compressed air are apart from the sample flow of the instrument.
   */
  aux?: 'vacuum' | 'air' | 'exhaust';
}

export type ParamValue = number | boolean | string;
export type Category = 'Flow' | 'Conditioning' | 'Diluters' | 'Instruments';

export interface ComponentType {
  id: string;
  name: string;
  category: Category;
  behavior: Behavior;
  shape: Shape;
  width: number;
  height: number;
  ports: PortDef[];
  /** Default parameter values for new instances. */
  params: Record<string, ParamValue>;
  custom?: boolean;
  /** Not offered in the component list; kept so older setups that use it still open. */
  hidden?: boolean;
  /** Short description shown when the component is selected. */
  info?: string;
  /** Manufacturer; groups the instrument list. */
  make?: string;
  /** Instrument class, where the app treats it specially. An smps is a DMA and a CPC in one box. */
  kind?: 'cpc' | 'dma' | 'psm' | 'smps';
  /** Changes the particles in a way that cannot be estimated, as a DMA or an oxidation flow reactor does: no number or mass concentration is given behind it. */
  alters?: boolean;
  /** Icon drawn on the box, by its name in icons.js. */
  icon?: string;
}

export type Rotation = 0 | 90 | 180 | 270;

export interface ComponentInstance {
  id: string;
  typeId: string;
  /** Center position on the canvas. */
  x: number;
  y: number;
  rotation: Rotation;
  /** Mirrored across the line through its inlet and outlet, so the ports on one side move to the other. */
  flip?: boolean;
  /** Size of a box the user resized, unrotated; unset = the size of its type. Only box shapes use it. */
  w?: number;
  h?: number;
  /** Icon of a box, by its name in icons.js: '' = none; unset = the icon of its type. */
  icon?: string;
  /** Size of the icon: small or medium; unset = large. */
  iconSize?: 'S' | 'M';
  /** Background color of a box, as #rrggbb, for example to show who brings it; unset = white. Only box shapes use it. */
  fill?: string;
  /** Opacity of the background over white, 0..1; unset = 1. */
  opacity?: number;
  label: string;
  params: Record<string, ParamValue>;
  /** How far the user dragged the text of a symbol from its place under the symbol. */
  labelOffset?: { dx: number; dy: number };
  /** A part of the vacuum or compressed air supply: hidden while utility lines are switched off. */
  utility?: boolean;
  /** Unit the user chose for a parameter, by parameter name; the parameter itself is stored in the first unit of its quantity (see units.ts). */
  units?: Record<string, string>;
}

export interface PortRef {
  component: string;
  port: string;
}

/** A tube end on no port: it lies loose on the canvas at x, y, for example while an instrument is swapped. */
export interface LooseEnd {
  x: number;
  y: number;
}

export type TubeEnd = PortRef | LooseEnd;

export const isLoose = (end: TubeEnd): end is LooseEnd => !('component' in end);

/** Id of the component or text box a tube end is on; '' for a loose end. */
export const endOn = (end: TubeEnd): string => (isLoose(end) ? '' : end.component);

export interface Tube<End extends TubeEnd = TubeEnd> {
  id: string;
  /** Display name, for example "T3". */
  name: string;
  from: End;
  to: End;
  materialId: string;
  /** Inner diameter in mm. */
  diameter: number;
  /** Length in cm; null until measured. */
  length: number | null;
  /** Number of 90° bends in the real tube; unset = none. The corners of the drawn line do not count. */
  bends?: number;
  waypoints: { x: number; y: number }[];
  /** Where the user dragged the name and flow text: a point at fraction t along the path, plus an offset. Unset = automatic. */
  label?: { t: number; dx: number; dy: number };
  /** A vacuum or compressed air line: hidden while utility lines are switched off. */
  utility?: boolean;
  /** Units the user chose for `length` and `diameter`; the values stay in cm and mm. */
  units?: Record<string, string>;
}

export interface Material {
  id: string;
  name: string;
  color: string;
  /** SVG dash pattern used by the publication theme; empty = solid. */
  dash: string;
}

/** Frame and background of a text box. */
export interface NoteBox {
  w: number;
  h: number;
  /** Edge color; unset = no edge. */
  stroke?: string;
  /** Background color; unset = none. */
  fill?: string;
  /** Opacity of the background, 0..1; unset = 1. */
  opacity?: number;
  /** Shows connection points for tubes. They are open ends: they set no flow. */
  ports?: boolean;
  /** Where the text sits; unset = centered. */
  align?: 'topleft';
  /**
   * What the box is in the flow calculation: an inlet (a source of sample air), an outlet,
   * or a part the flow passes through (what enters leaves, unchanged); unset = an open end.
   */
  role?: 'inlet' | 'outlet' | 'through';
  /** Settings of the role: concentrations of an inlet as on the Inlet component, `flow` of an outlet. */
  params?: Record<string, ParamValue>;
  /** Units the user chose for the settings, by name. */
  units?: Record<string, string>;
}

/** Free text on the drawing, for a title or a remark; with `box` a text box. */
export interface Note {
  id: string;
  /** Left end of the first line's baseline; the top left corner of a text box. */
  x: number;
  y: number;
  text: string;
  /** Font size in px. */
  size: number;
  box?: NoteBox;
}

export interface Project {
  /** Version 1 files stored tube length in m; they are converted on load. */
  version: 2;
  components: ComponentInstance[];
  tubes: Tube[];
  materials: Material[];
  customTypes: ComponentType[];
  nextTube: number;
  /** Draw tubes with rounded bends instead of square corners. */
  curved?: boolean;
  /** Particle sizes in nm for which tubing losses are calculated. */
  lossSizes?: number[];
  notes?: Note[];
  /** Where the user dragged the tubing legend: its top left corner. Unset = under the drawing. */
  legend?: { x: number; y: number };
  /** Names in the color legend, by the color a background shows over white (#rrggbb); see colors.ts. */
  colorNames?: Record<string, string>;
  /** Heading of the color legend, for example "Provided by"; unset = none. */
  colorTitle?: string;
  /** Where the user dragged the color legend: its top left corner. Unset = beside the tubing legend. */
  colorLegend?: { x: number; y: number };
  /** Kinds of information the user switched off on the drawing; see DISPLAY_OPTIONS. */
  hide?: string[];
  /** Units the user chose for settings of the whole setup: `lossSizes`. */
  units?: Record<string, string>;
}
