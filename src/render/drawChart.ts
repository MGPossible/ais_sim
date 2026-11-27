import type { SimEngine } from '../model/engine';
import { nf } from '../ui/format';

export type Quantity = 'V' | 'P' | 'psi';

export const QUANTITY_LABEL: Record<Quantity, string> = {
  V: 'Relatives Volumen V/V₀',
  P: 'Turgordruck P (MPa)',
  psi: 'Wasserpotenzial Ψ (MPa)',
};

const DEFAULT_RANGE: Record<Quantity, [number, number]> = {
  V: [0.5, 1.1],
  P: [0, 1],
  psi: [-2.5, 0.2],
};

export const SERIES_COLORS = ['#38bdf8', '#fbbf24', '#f472b6', '#a3e635'];
export const SERIES_DASH: number[][] = [[], [8, 4], [2, 4], [10, 4, 2, 4]];

export function drawChart(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  engine: SimEngine,
  q: Quantity,
): void {
  const padL = 54;
  const padR = 14;
  const padT = 14;
  const padB = 34;
  ctx.fillStyle = '#0b1d2a';
  ctx.fillRect(0, 0, w, h);

  let [ymin, ymax] = DEFAULT_RANGE[q];
  for (const s of engine.series) {
    for (const v of s[q]) {
      if (v < ymin) ymin = v;
      if (v > ymax) ymax = v;
    }
  }
  const padY = (ymax - ymin) * 0.05;
  ymin -= padY;
  ymax += padY;
  const tmax = Math.max(60, Math.ceil(engine.time / 30) * 30);
  const X = (t: number) => padL + (t / tmax) * (w - padL - padR);
  const Y = (v: number) => padT + (1 - (v - ymin) / (ymax - ymin)) * (h - padT - padB);

  ctx.font = '12px system-ui, sans-serif';
  ctx.fillStyle = '#cbd5e1';
  ctx.strokeStyle = 'rgba(148,163,184,0.25)';
  ctx.lineWidth = 1;
  ctx.setLineDash([]);
  ctx.textAlign = 'right';
  for (let i = 0; i <= 5; i++) {
    const v = ymin + ((ymax - ymin) * i) / 5;
    ctx.beginPath();
    ctx.moveTo(padL, Y(v));
    ctx.lineTo(w - padR, Y(v));
    ctx.stroke();
    ctx.fillText(nf(2).format(v), padL - 6, Y(v) + 4);
  }
  ctx.textAlign = 'center';
  for (let i = 0; i <= 5; i++) {
    const t = (tmax * i) / 5;
    ctx.fillText(nf(0).format(t), X(t), h - padB + 16);
  }
  ctx.fillText('Zeit t (s)', (padL + w - padR) / 2, h - 6);

  if (q === 'V') {
    ctx.strokeStyle = 'rgba(248,250,252,0.6)';
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(padL, Y(1));
    ctx.lineTo(w - padR, Y(1));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.textAlign = 'left';
    ctx.fillText('Grenzplasmolyse (V = 1)', padL + 6, Y(1) - 5);
  }

  engine.series.forEach((s, i) => {
    ctx.strokeStyle = SERIES_COLORS[i % SERIES_COLORS.length]!;
    ctx.setLineDash(SERIES_DASH[i % SERIES_DASH.length]!);
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    s.t.forEach((t, k) => {
      const x = X(t);
      const y = Y(s[q][k]!);
      if (k === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  });
  ctx.setLineDash([]);
}