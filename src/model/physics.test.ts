import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PARAMS,
  type CellState,
  type ModelParams,
  equilibriumVolume,
  initialState,
  limitPlasmolysisConcentration,
  osmoticPotentialMPa,
  phaseOf,
  potentials,
  stepRK4,
} from './physics';

function run(p: ModelParams, cOut: number, s0: CellState, tEnd: number, dt = 0.05): CellState {
  let s = s0;
  const n = Math.round(tEnd / dt);
  for (let i = 0; i < n; i++) s = stepRK4(s, p, cOut, dt);
  return s;
}

describe('Osmotisches Potenzial (van-\'t-Hoff)', () => {
  it('1 osmol/L bei 25 °C ≈ −2,479 MPa', () => {
    expect(osmoticPotentialMPa(1, 25)).toBeCloseTo(-2.479, 3);
  });
  it('ist proportional zur Temperatur (Kelvin)', () => {
    expect(osmoticPotentialMPa(1, 50) / osmoticPotentialMPa(1, 0)).toBeCloseTo(323.15 / 273.15, 10);
  });
});

describe('Anfangszustand', () => {
  it('ist turgeszent und im Gleichgewicht mit Wasser (Ψ = 0)', () => {
    const s = initialState(DEFAULT_PARAMS);
    const pot = potentials(s, DEFAULT_PARAMS, 0);
    expect(s.V).toBeGreaterThan(1);
    expect(pot.P).toBeGreaterThan(0);
    expect(Math.abs(pot.psi)).toBeLessThan(1e-9);
    expect(phaseOf(s.V, pot.P)).toBe('turgid');
  });
});

describe('Plasmolyse und Deplasmolyse (Saccharose)', () => {
  const p = DEFAULT_PARAMS;
  it('hypertonisch: V < 1, Turgor 0, Gleichgewicht erreicht', () => {
    const s = run(p, 0.6, initialState(p), 2500);
    expect(s.V).toBeLessThan(1);
    expect(potentials(s, p, 0.6).P).toBe(0);
    const pot = potentials(s, p, 0.6);
    expect(Math.abs(pot.psi - pot.psiOut)).toBeLessThan(1e-3);
    expect(phaseOf(s.V, 0)).toBe('plasmolysed');
    // Für ideale Lösung: V = c_Zelle / c_außen
    expect(s.V).toBeCloseTo(0.3 / 0.6, 2);
  });
  it('Grenzplasmolyse bei c_außen = c_Zellsaft', () => {
    const c = limitPlasmolysisConcentration(p);
    const s = run(p, c, initialState(p), 3000);
    expect(s.V).toBeCloseTo(1, 2);
  });
  it('NaCl (i = 2): Grenzplasmolyse bei halber Konzentration', () => {
    const q = { ...p, solute: 'nacl' as const };
    expect(limitPlasmolysisConcentration(q)).toBeCloseTo(0.15, 10);
    const s = run(q, 0.15, initialState(q), 3000);
    expect(s.V).toBeCloseTo(1, 2);
  });
  it('Deplasmolyse: Rückkehr zum turgeszenten Gleichgewicht in Wasser', () => {
    const plasm = run(p, 0.6, initialState(p), 2500);
    const back = run(p, 0, plasm, 3000);
    expect(back.V).toBeCloseTo(equilibriumVolume(p, 0), 3);
  });
});

describe('Glycerin (permeierend)', () => {
  const p = { ...DEFAULT_PARAMS, solute: 'glycerol' as const };
  it('Zelle plasmolysiert zuerst, deplasmolysiert dann spontan', () => {
    let s = initialState(p);
    let minV = s.V;
    for (let i = 0; i < 200000; i++) { // 10.000 s Modellzeit
      s = stepRK4(s, p, 0.6, 0.05);
      minV = Math.min(minV, s.V);
    }
    expect(minV).toBeLessThan(0.9);
    expect(s.V).toBeCloseTo(equilibriumVolume(p, 0), 3);
    expect(s.nP / s.V).toBeCloseTo(0.6, 3);
  });
});

describe('Numerik', () => {
  it('Ergebnis ist unabhängig von der Schrittweite (dt = 0,05 vs. 0,025)', () => {
    const p = DEFAULT_PARAMS;
    const a = run(p, 0.5, initialState(p), 20, 0.05);
    const b = run(p, 0.5, initialState(p), 20, 0.025);
    expect(Math.abs(a.V - b.V)).toBeLessThan(1e-4);
  });
  it('bleibt bei Extremwerten endlich und positiv', () => {
    const p = { ...DEFAULT_PARAMS, solute: 'nacl' as const, epsilonMPa: 50 };
    const s = run(p, 1.0, initialState(p), 500);
    expect(Number.isFinite(s.V)).toBe(true);
    expect(s.V).toBeGreaterThan(0);
  });
});