import {
  DEFAULT_PARAMS,
  type CellState,
  type ModelParams,
  type Phase,
  SOLUTES,
  dVdt,
  initialState,
  limitPlasmolysisConcentration,
  phaseOf,
  potentials,
  stepRK4,
} from './physics';
import { nf } from '../ui/format';

export const DT = 0.05; // fester Simulationszeitschritt in s
const MAX_STEPS_PER_FRAME = 200;
const SAMPLE_INTERVAL = 0.5;
const MAX_POINTS = 2400;

export type Mode = 'single' | 'compare';

export interface Snapshot {
  V: number;
  P: number;
  psiS: number;
  psi: number;
  psiOut: number;
  cIn: number;
  cOut: number;
  dV: number;
  degree: number;
  phase: Phase;
}

export interface Series {
  t: number[];
  V: number[];
  P: number[];
  psi: number[];
}

export class SimEngine {
  params: ModelParams = { ...DEFAULT_PARAMS };
  mode: Mode = 'single';
  cOutSingle = 0.4;
  washing = false;
  speed = 4;
  time = 0;
  states: CellState[] = [];
  series: Series[] = [];
  private acc = 0;
  private lastSample = 0;

  constructor() {
    this.reset();
  }

  reset(): void {
    const n = this.mode === 'single' ? 1 : 4;
    this.states = Array.from({ length: n }, () => initialState(this.params));
    this.series = Array.from({ length: n }, () => ({ t: [], V: [], P: [], psi: [] }));
    this.time = 0;
    this.acc = 0;
    this.lastSample = 0;
    this.sample();
  }

  /** Effektive Außenkonzentrationen (mol/L) der Zellen. */
  concs(): number[] {
    const gp = limitPlasmolysisConcentration(this.params);
    const base = this.mode === 'single' ? [this.cOutSingle] : [0, 0.5, 1, 2].map((m) => m * gp);
    return this.washing ? base.map(() => 0) : base;
  }

  cellLabels(): string[] {
    const c = this.concs();
    if (this.mode === 'single') {
      return [`${SOLUTES[this.params.solute].label}: ${nf(2).format(c[0] ?? 0)} mol/L`];
    }
    const names = ['Wasser', '0,5 × c_GP', '1 × c_GP', '2 × c_GP'];
    return c.map((v, i) => `${names[i]} (${nf(2).format(v)} mol/L)`);
  }

  advance(dtReal: number): void {
    this.acc += Math.min(Math.max(dtReal, 0), 0.1) * this.speed;
    const c = this.concs();
    let n = 0;
    while (this.acc >= DT && n < MAX_STEPS_PER_FRAME) {
      for (let i = 0; i < this.states.length; i++) {
        this.states[i] = stepRK4(this.states[i]!, this.params, c[i] ?? 0, DT);
      }
      this.time += DT;
      this.acc -= DT;
      n++;
      if (this.time - this.lastSample >= SAMPLE_INTERVAL - 1e-9) this.sample();
    }
    if (this.acc >= DT) this.acc = 0; // Rückstand verwerfen, kein Aufschaukeln
  }

  private sample(): void {
    const c = this.concs();
    this.lastSample = this.time;
    this.states.forEach((s, i) => {
      const pot = potentials(s, this.params, c[i] ?? 0);
      const ser = this.series[i]!;
      ser.t.push(this.time);
      ser.V.push(s.V);
      ser.P.push(pot.P);
      ser.psi.push(pot.psi);
      if (ser.t.length > MAX_POINTS) {
        ser.t.shift();
        ser.V.shift();
        ser.P.shift();
        ser.psi.shift();
      }
    });
  }

  snapshots(): Snapshot[] {
    const c = this.concs();
    return this.states.map((s, i) => {
      const cOut = c[i] ?? 0;
      const pot = potentials(s, this.params, cOut);
      return {
        V: s.V,
        P: pot.P,
        psiS: pot.psiS,
        psi: pot.psi,
        psiOut: pot.psiOut,
        cIn: pot.cIn,
        cOut,
        dV: dVdt(s.V, s.nP, this.params, cOut),
        degree: Math.max(0, 1 - s.V),
        phase: phaseOf(s.V, pot.P),
      };
    });
  }
}