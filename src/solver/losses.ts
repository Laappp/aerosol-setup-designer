/**
 * Particle transport and pressure drop in tubing at 20 °C and 101.3 kPa, for spheres of unit density.
 * Covers diffusion to the wall, gravitational settling in a horizontal tube, and inertial losses in bends and contractions.
 * Inlets, enlargements, valves and electrostatic losses are not included.
 * The bend and contraction equations are the ones collected by von der Weiden et al. (2009), Atmos. Meas. Tech. 2, 479.
 */

const TEMPERATURE = 293.15; // K
const VISCOSITY = 1.81e-5; // Pa s
const AIR_DENSITY = 1.204; // kg/m³
const MEAN_FREE_PATH = 66.5e-9; // m
const BOLTZMANN = 1.380649e-23; // J/K
const GRAVITY = 9.81; // m/s²
const PARTICLE_DENSITY = 1000; // kg/m³

/** Loss sizes in nm used when the setup does not set its own. */
export const DEFAULT_LOSS_SIZES = [10, 100, 1000];

export const LAMINAR_LIMIT = 2300;
export const TURBULENT_LIMIT = 4000;

/** Reynolds number for a flow in L/min through an inner diameter in mm. */
export function reynolds(flowLpm: number, diameterMm: number): number | null {
  if (!(diameterMm > 0)) return null;
  return (4 * AIR_DENSITY * (Math.abs(flowLpm) / 60000)) / (Math.PI * VISCOSITY * (diameterMm / 1000));
}

export function flowRegime(re: number): 'laminar' | 'transitional' | 'turbulent' {
  return re <= LAMINAR_LIMIT ? 'laminar' : re < TURBULENT_LIMIT ? 'transitional' : 'turbulent';
}

/** Cunningham slip correction for a particle diameter in m. */
function slip(d: number): number {
  const kn = (2 * MEAN_FREE_PATH) / d;
  return 1 + kn * (1.257 + 0.4 * Math.exp(-1.1 / kn));
}

/** Relaxation time in s for a particle diameter in m. */
function relaxationTime(d: number): number {
  return (PARTICLE_DENSITY * d * d * slip(d)) / (18 * VISCOSITY);
}

/** Stokes number of a particle (nm) in a flow (L/min) through an inner diameter (mm): stopping distance over tube diameter. */
function stokes(flowLpm: number, diameterMm: number, sizeNm: number): number {
  const tube = diameterMm / 1000;
  const speed = Math.abs(flowLpm) / 60000 / ((Math.PI * tube * tube) / 4);
  return (relaxationTime(sizeNm * 1e-9) * speed) / tube;
}

/**
 * Pressure drop in Pa over a straight tube: flow in L/min, inner diameter in mm, length in cm.
 * Null when the length is not set. The air is taken as incompressible, and fittings are not counted.
 */
export function tubePressureDrop(flowLpm: number, diameterMm: number, lengthCm: number | null): number | null {
  if (lengthCm === null || !(diameterMm > 0)) return null;
  const q = Math.abs(flowLpm) / 60000;
  if (!(q > 0)) return 0;
  const length = lengthCm / 100;
  const tube = diameterMm / 1000;
  const re = reynolds(flowLpm, diameterMm) as number;
  // Hagen–Poiseuille.
  if (re <= LAMINAR_LIMIT) return (128 * VISCOSITY * length * q) / (Math.PI * tube ** 4);
  // Darcy–Weisbach with the Blasius friction factor for a smooth pipe.
  const speed = q / ((Math.PI * tube * tube) / 4);
  return (0.316 * re ** -0.25 * (length / tube) * AIR_DENSITY * speed * speed) / 2;
}

/**
 * Fraction of particles of one size (nm) that pass a number of 90° bends in a tube, after Pui et al. (1987).
 * Holds for smooth bends with a radius of 5 to 30 tube radii; a sharp elbow loses more.
 */
export function bendPenetration(flowLpm: number, diameterMm: number, bends: number, sizeNm: number): number {
  if (!(bends > 0) || !(diameterMm > 0) || !(sizeNm > 0) || !(Math.abs(flowLpm) > 0)) return 1;
  const stk = stokes(flowLpm, diameterMm, sizeNm);
  const angle = (bends * Math.PI) / 2;
  if ((reynolds(flowLpm, diameterMm) as number) <= LAMINAR_LIMIT) {
    const x = stk / 0.171;
    return (1 + x ** (0.452 * x + 2.242)) ** ((-2 / Math.PI) * angle);
  }
  return Math.exp(-2.823 * stk * angle);
}

/** Half-angle in degrees taken for a contraction: an abrupt step, the worst case of the correlation. */
const CONTRACTION_HALF_ANGLE = 90;

/**
 * Fraction of particles of one size (nm) that pass a step from one inner diameter (mm) to a smaller one,
 * after Muyshondt et al. (1996). The Stokes number is taken in the narrow tube. An enlargement has no loss here.
 */
export function contractionPenetration(flowLpm: number, fromMm: number, toMm: number, sizeNm: number): number {
  if (!(toMm > 0) || !(toMm < fromMm) || !(sizeNm > 0) || !(Math.abs(flowLpm) > 0)) return 1;
  const x = stokes(flowLpm, toMm, sizeNm) * (1 - (toMm / fromMm) ** 2);
  return 1 - 1 / (1 + (x / (3.14 * Math.exp(-0.0185 * CONTRACTION_HALF_ANGLE))) ** -1.24);
}

/** Diffusion coefficient in m²/s for a particle diameter in nm. */
export function diffusionCoefficient(sizeNm: number): number {
  const d = sizeNm * 1e-9;
  return (BOLTZMANN * TEMPERATURE * slip(d)) / (3 * Math.PI * VISCOSITY * d);
}

/**
 * Fraction of particles of one size (nm) that pass a tube: flow in L/min, inner diameter in mm, length in cm.
 * Null when the length is not set or there is no flow.
 */
export function tubePenetration(flowLpm: number, diameterMm: number, lengthCm: number | null, sizeNm: number): number | null {
  const q = Math.abs(flowLpm) / 60000;
  if (lengthCm === null || !(diameterMm > 0) || !(sizeNm > 0) || !(q > 0)) return null;
  const length = lengthCm / 100;
  const tube = diameterMm / 1000;
  const d = sizeNm * 1e-9;
  const diffusion = diffusionCoefficient(sizeNm);
  const re = reynolds(flowLpm, diameterMm) as number;

  let byDiffusion: number;
  if (re <= LAMINAR_LIMIT) {
    // Gormley and Kennedy (1949), in the form given by Hinds (1999).
    const m = (diffusion * length) / q;
    byDiffusion = m < 0.009 ? 1 - 5.5 * m ** (2 / 3) + 3.77 * m : 0.819 * Math.exp(-11.5 * m) + 0.0975 * Math.exp(-70.1 * m);
  } else {
    // Turbulent deposition velocity from the Sherwood number correlation of Friedlander (1977).
    const schmidt = VISCOSITY / (AIR_DENSITY * diffusion);
    const velocity = (0.0118 * re ** (7 / 8) * schmidt ** (1 / 3) * diffusion) / tube;
    byDiffusion = Math.exp((-Math.PI * tube * length * velocity) / q);
  }

  // Settling in a horizontal tube with laminar flow (Fuchs 1964). A vertical tube loses less.
  const speed = q / ((Math.PI * tube * tube) / 4);
  const settling = relaxationTime(d) * GRAVITY;
  const e = (3 * length * settling) / (4 * tube * speed);
  let bySettling = 0;
  if (e < 1) {
    const k = Math.cbrt(e);
    const r = Math.sqrt(1 - k * k);
    bySettling = 1 - (2 / Math.PI) * (2 * e * r - k * r + Math.asin(k));
  }
  return Math.min(1, Math.max(0, byDiffusion * bySettling));
}
