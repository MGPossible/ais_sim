/**
 * Physikalisches Modell einer Pflanzenzelle in Außenlösung.
 *
 * Zustand: V  = Protoplastenvolumen relativ zum Volumen V₀ bei entspannter Wand (P = 0)
 *          nP = Stoffmenge permeierender Substanz im Protoplasten (in mol/L · V₀)
 *
 * Wasserpotenzial: Ψ = Ψs + P
 *   Ψs = −(osmotisch aktive Teilchen) · R · T   (van 't Hoff, ideale Lösung)
 *   P  = ε · (V − 1) für V > 1, sonst 0          (linear-elastische Wand)
 * Wasserfluss:     dV/dt = k · (Ψ_außen − Ψ_innen)
 * Permeation:      dnP/dt = Ps · (c_außen − nP/V)   (nur Glycerin)
 */

export const GAS_CONSTANT = 8.314462618; // J/(mol·K)

export type Solute = 'sucrose' | 'nacl' | 'glycerol';

export interface SoluteInfo {
  label: string;
  /** Teilchenzahl pro Formeleinheit (ideal, Aktivitätskoeffizient 1) */
  vantHoff: number;
  permeant: boolean;
}

export const SOLUTES: Record<Solute, SoluteInfo> = {
  sucrose: { label: 'Saccharose', vantHoff: 1, permeant: false },
  nacl: { label: 'Natriumchlorid (NaCl)', vantHoff: 2, permeant: false },
  glycerol: { label: 'Glycerin (dringt ein)', vantHoff: 1, permeant: true },
};

export interface ModelParams {
  solute: Solute;
  /** Osmolarität des Zellsafts bei V = 1 in osmol/L */
  cellOsmolarity: number;
  /** Volumetrischer Elastizitätsmodul der Wand in MPa */
  epsilonMPa: number;
  temperatureC: number;
  /** Didaktische Wasserleitfähigkeit in 1/(MPa·s) bezogen auf V₀ */
  waterK: number;
  /** Didaktische Permeabilität für Glycerin in 1/s */
  solutePerm: number;
}

export const DEFAULT_PARAMS: ModelParams = {
  solute: 'sucrose',
  cellOsmolarity: 0.3,
  epsilonMPa: 10,
  temperatureC: 20,
  waterK: 0.01,
  solutePerm: 0.002,
};

export interface CellState {
  V: number;
  nP: number;
}

export interface Potentials {
  psiS: number;
  P: number;
  psi: number;
  psiOut: number;
  cIn: number;
}

export const V_MIN = 0.05;

/** Osmotisches Potenzial in MPa für eine Osmolarität in osmol/L. */
export function osmoticPotentialMPa(osmolarity: number, temperatureC: number): number {
  // osmol/L → mol/m³ (·1000); Pa → MPa (/1e6)
  return (-osmolarity * 1000 * GAS_CONSTANT * (temperatureC + 273.15)) / 1e6;
}

export function turgorMPa(V: number, epsilonMPa: number): number {
  return V > 1 ? epsilonMPa * (V - 1) : 0;
}

export function potentials(s: CellState, p: ModelParams, cOut: number): Potentials {
  const cIn = (p.cellOsmolarity + s.nP) / s.V;
  const psiS = osmoticPotentialMPa(cIn, p.temperatureC);
  const P = turgorMPa(s.V, p.epsilonMPa);
  const psiOut = osmoticPotentialMPa(SOLUTES[p.solute].vantHoff * cOut, p.temperatureC);
  return { psiS, P, psi: psiS + P, psiOut, cIn };
}

export function dVdt(V: number, nP: number, p: ModelParams, cOut: number): number {
  const pot = potentials({ V, nP }, p, cOut);
  return p.waterK * (pot.psiOut - pot.psi);
}

export function dnPdt(V: number, nP: number, p: ModelParams, cOut: number): number {
  return SOLUTES[p.solute].permeant ? p.solutePerm * (cOut - nP / V) : 0;
}

/** Ein Runge-Kutta-4-Schritt (fester Zeitschritt dt in s). */
export function stepRK4(s: CellState, p: ModelParams, cOut: number, dt: number): CellState {
  const { V, nP } = s;
  const k1V = dVdt(V, nP, p, cOut);
  const k1N = dnPdt(V, nP, p, cOut);
  const k2V = dVdt(V + 0.5 * dt * k1V, nP + 0.5 * dt * k1N, p, cOut);
  const k2N = dnPdt(V + 0.5 * dt * k1V, nP + 0.5 * dt * k1N, p, cOut);
  const k3V = dVdt(V + 0.5 * dt * k2V, nP + 0.5 * dt * k2N, p, cOut);
  const k3N = dnPdt(V + 0.5 * dt * k2V, nP + 0.5 * dt * k2N, p, cOut);
  const k4V = dVdt(V + dt * k3V, nP + dt * k3N, p, cOut);
  const k4N = dnPdt(V + dt * k3V, nP + dt * k3N, p, cOut);
  return {
    V: Math.max(V_MIN, V + (dt / 6) * (k1V + 2 * k2V + 2 * k3V + k4V)),
    nP: Math.max(0, nP + (dt / 6) * (k1N + 2 * k2N + 2 * k3N + k4N)),
  };
}

/** Gleichgewichtsvolumen ohne permeierenden Stoff (Bisektion; f ist monoton in V). */
export function equilibriumVolume(p: ModelParams, cOut: number): number {
  let lo = V_MIN;
  let hi = 10;
  for (let i = 0; i < 100; i++) {
    const mid = 0.5 * (lo + hi);
    const pot = potentials({ V: mid, nP: 0 }, p, cOut);
    if (pot.psi - pot.psiOut > 0) hi = mid;
    else lo = mid;
  }
  return 0.5 * (lo + hi);
}

/** Anfangszustand: voll turgeszente Zelle im Gleichgewicht mit reinem Wasser. */
export function initialState(p: ModelParams): CellState {
  return { V: equilibriumVolume(p, 0), nP: 0 };
}

export type Phase = 'turgid' | 'limit' | 'plasmolysed';

export function phaseOf(V: number, P: number): Phase {
  if (P > 0.01) return 'turgid';
  if (V < 0.995) return 'plasmolysed';
  return 'limit';
}

/** Konzentration des nicht permeierenden Stoffs bei Grenzplasmolyse (V = 1, P = 0), mol/L. */
export function limitPlasmolysisConcentration(p: ModelParams): number {
  return p.cellOsmolarity / SOLUTES[p.solute].vantHoff;
}