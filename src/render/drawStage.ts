import type { SimEngine, Snapshot } from '../model/engine';
import { roundedRectPath } from './canvasUtil';

function drawArrow(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  head: number,
): void {
  const a = Math.atan2(y2 - y1, x2 - x1);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - head * Math.cos(a - 0.45), y2 - head * Math.sin(a - 0.45));
  ctx.lineTo(x2 - head * Math.cos(a + 0.45), y2 - head * Math.sin(a + 0.45));
  ctx.closePath();
  ctx.fill();
}

export function drawCell(
  ctx: CanvasRenderingContext2D,
  bx: number,
  by: number,
  bw: number,
  bh: number,
  s: Snapshot,
  label: string,
  arrows: boolean,
): void {
  const cx = bx + bw / 2;
  const cy = by + bh * 0.45;
  const W0 = Math.min(bw * 0.52, bh * 0.52 * 1.5);
  const H0 = W0 / 1.5;
  const bath = Math.min(s.cOut / 1.0, 1);

  // Außenlösung
  ctx.fillStyle = `rgba(56,189,248,${0.08 + 0.3 * bath})`;
  roundedRectPath(ctx, bx + 4, by + 4, bw - 8, bh - 8, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(148,163,184,0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Zellwand und Hohlraum (Wand dehnt sich bei Turgor leicht: Fläche ∝ V)
  const cav = s.V >= 1 ? Math.sqrt(s.V) : 1;
  const cw = W0 * cav;
  const ch = H0 * cav;
  const wt = W0 * 0.05;
  ctx.fillStyle = '#a8895a';
  roundedRectPath(ctx, cx - cw / 2 - wt, cy - ch / 2 - wt, cw + 2 * wt, ch + 2 * wt, W0 * 0.06 + wt);
  ctx.fill();
  ctx.fillStyle = '#0f2a3a';
  roundedRectPath(ctx, cx - cw / 2, cy - ch / 2, cw, ch, W0 * 0.06);
  ctx.fill();
  ctx.fillStyle = `rgba(56,189,248,${0.08 + 0.3 * bath})`;
  ctx.fill();

  // Protoplast (Fläche ∝ V; Ecken runden sich bei zunehmender Plasmolyse ab)
  const sp = s.V >= 1 ? cav : Math.sqrt(s.V);
  const pw = W0 * sp;
  const ph = H0 * sp;
  const rr = W0 * (0.06 + 0.5 * Math.max(0, 1 - sp));
  ctx.fillStyle = 'rgba(74,163,106,0.65)';
  roundedRectPath(ctx, cx - pw / 2, cy - ph / 2, pw, ph, rr);
  ctx.fill();
  ctx.strokeStyle = '#86efac';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Vakuole: dunkler bei höherer Zellsaftkonzentration
  const dens = Math.min(s.cIn / 1.2, 1);
  ctx.fillStyle = `rgba(167,139,250,${0.25 + 0.5 * dens})`;
  roundedRectPath(ctx, cx - pw * 0.39, cy - ph * 0.37, pw * 0.78, ph * 0.74, rr * 0.9);
  ctx.fill();

  // Zellkern
  ctx.fillStyle = '#fde68a';
  ctx.beginPath();
  ctx.ellipse(cx - pw * 0.43, cy - ph * 0.42, Math.min(pw, ph) * 0.07, Math.min(pw, ph) * 0.06, 0, 0, Math.PI * 2);
  ctx.fill();

  // Wasserpfeile: Richtung = Nettofluss, Länge ∝ |dV/dt|
  const m = Math.min(Math.abs(s.dV) / 0.03, 1);
  if (arrows && m > 0.03) {
    const inward = s.dV > 0;
    const L = (10 + 30 * m) * (W0 / 220 + 0.5);
    const gap = wt + 3;
    const pts: Array<[number, number, number, number]> = [
      [cx - cw / 4, cy - ch / 2 - gap, 0, -1],
      [cx + cw / 4, cy - ch / 2 - gap, 0, -1],
      [cx - cw / 4, cy + ch / 2 + gap, 0, 1],
      [cx + cw / 4, cy + ch / 2 + gap, 0, 1],
      [cx - cw / 2 - gap, cy, -1, 0],
      [cx + cw / 2 + gap, cy, 1, 0],
    ];
    ctx.strokeStyle = '#7dd3fc';
    ctx.fillStyle = '#7dd3fc';
    ctx.lineWidth = 2.5;
    for (const [x, y, nx, ny] of pts) {
      const ox = x + nx * L;
      const oy = y + ny * L;
      if (inward) drawArrow(ctx, ox, oy, x, y, 8);
      else drawArrow(ctx, x, y, ox, oy, 8);
    }
  }

  // Beschriftung
  ctx.fillStyle = '#e2e8f0';
  ctx.textAlign = 'center';
  ctx.font = `600 ${Math.max(11, Math.min(15, bw / 26))}px system-ui, sans-serif`;
  ctx.fillText(label, cx, by + bh - 12, bw - 16);
}

export function drawStage(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  engine: SimEngine,
  arrows: boolean,
): void {
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#0b1d2a';
  ctx.fillRect(0, 0, w, h);
  const snaps = engine.snapshots();
  const labels = engine.cellLabels();
  const n = snaps.length;
  const cols = n === 1 ? 1 : w > h * 1.3 ? 4 : 2;
  const rows = Math.ceil(n / cols);
  const bw = w / cols;
  const bh = h / rows;
  snaps.forEach((s, i) => {
    drawCell(ctx, (i % cols) * bw, Math.floor(i / cols) * bh, bw, bh, s, labels[i] ?? '', arrows);
  });
}