import { useCallback, useEffect, useRef, useState } from 'react';
import { SimEngine, type Mode, type Snapshot } from './model/engine';
import { SOLUTES, type Phase, type Solute, limitPlasmolysisConcentration, DEFAULT_PARAMS } from './model/physics';
import { prepareCanvas } from './render/canvasUtil';
import { drawStage } from './render/drawStage';
import { QUANTITY_LABEL, SERIES_COLORS, SERIES_DASH, drawChart, type Quantity } from './render/drawChart';
import { NumberField } from './ui/NumberField';
import { nf } from './ui/format';

const PHASE_TEXT: Record<Phase, string> = {
  turgid: 'turgeszent',
  limit: 'Grenzplasmolyse',
  plasmolysed: 'plasmolysiert',
};

const DEFAULTS = {
  solute: 'sucrose' as Solute,
  cellOsm: DEFAULT_PARAMS.cellOsmolarity,
  eps: DEFAULT_PARAMS.epsilonMPa,
  tempC: DEFAULT_PARAMS.temperatureC,
  cOut: 0.4,
  speed: 4,
};

export default function App() {
  const engineRef = useRef<SimEngine | null>(null);
  if (!engineRef.current) engineRef.current = new SimEngine();
  const engine = engineRef.current;

  const [running, setRunning] = useState(false);
  const [solute, setSolute] = useState<Solute>(DEFAULTS.solute);
  const [cellOsm, setCellOsm] = useState(DEFAULTS.cellOsm);
  const [eps, setEps] = useState(DEFAULTS.eps);
  const [tempC, setTempC] = useState(DEFAULTS.tempC);
  const [cOut, setCOut] = useState(DEFAULTS.cOut);
  const [speed, setSpeed] = useState(DEFAULTS.speed);
  const [mode, setMode] = useState<Mode>('single');
  const [washing, setWashing] = useState(false);
  const [expert, setExpert] = useState(false);
  const [arrows, setArrows] = useState(true);
  const [quantity, setQuantity] = useState<Quantity>('V');
  const [snaps, setSnaps] = useState<Snapshot[]>([]);
  const [time, setTime] = useState(0);
  const [announce, setAnnounce] = useState('');

  const stageRef = useRef<HTMLCanvasElement>(null);
  const chartRef = useRef<HTMLCanvasElement>(null);
  const runningRef = useRef(false);
  const optsRef = useRef({ arrows, quantity });
  const lastPhase = useRef<Phase | null>(null);
  runningRef.current = running;
  optsRef.current = { arrows, quantity };

  const refresh = useCallback(() => {
    const s = engine.snapshots();
    setSnaps(s);
    setTime(engine.time);
    const ph = s[0]?.phase ?? null;
    if (ph && ph !== lastPhase.current) {
      lastPhase.current = ph;
      setAnnounce(`Zelle ist jetzt ${PHASE_TEXT[ph]}.`);
    }
  }, [engine]);

  // Live-Parameter (kein Neustart nötig)
  useEffect(() => {
    engine.params = { ...engine.params, temperatureC: tempC };
    engine.cOutSingle = cOut;
    engine.speed = speed;
    engine.washing = washing;
    refresh();
  }, [engine, tempC, cOut, speed, washing, refresh]);

  // Parameter, die den Anfangszustand verändern → Neustart
  useEffect(() => {
    engine.params = { ...engine.params, solute, cellOsmolarity: cellOsm, epsilonMPa: eps, temperatureC: tempC };
    engine.mode = mode;
    engine.reset();
    refresh();
    // tempC bewusst nicht als Abhängigkeit: Temperatur wirkt live
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine, solute, cellOsm, eps, mode, refresh]);

  // Animationsschleife: Berechnung (fester Schritt) und Zeichnen sind getrennt
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let lastUi = 0;
    const frame = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      if (runningRef.current) engine.advance(dt);
      const st = prepareCanvas(stageRef.current);
      if (st) drawStage(st.ctx, st.w, st.h, engine, optsRef.current.arrows);
      const ch = prepareCanvas(chartRef.current);
      if (ch) drawChart(ch.ctx, ch.w, ch.h, engine, optsRef.current.quantity);
      if (runningRef.current && now - lastUi > 120) {
        lastUi = now;
        refresh();
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [engine, refresh]);

  const resetRun = () => {
    setRunning(false);
    setWashing(false);
    engine.washing = false;
    engine.reset();
    lastPhase.current = null;
    refresh();
  };

  const restoreDefaults = () => {
    setRunning(false);
    setWashing(false);
    setSolute(DEFAULTS.solute);
    setCellOsm(DEFAULTS.cellOsm);
    setEps(DEFAULTS.eps);
    setTempC(DEFAULTS.tempC);
    setCOut(DEFAULTS.cOut);
    setSpeed(DEFAULTS.speed);
    setMode('single');
  };

  const gp = limitPlasmolysisConcentration({ ...DEFAULT_PARAMS, solute, cellOsmolarity: cellOsm });
  const labels = engine.cellLabels();
  const f2 = nf(2);
  const f3 = nf(3);
  const pct = (v: number) => `${nf(1).format(v * 100)} %`;

  return (
    <div className="app">
      <header className="top">
        <div>
          <h1>Plasmolyse und Deplasmolyse</h1>
          <p className="sub">Osmose an einer Pflanzenzelle: Wasserpotenzial, Turgor und Zellvolumen</p>
        </div>
        <div className="seg" role="group" aria-label="Ansicht">
          <button type="button" aria-pressed={!expert} onClick={() => setExpert(false)}>Einfach</button>
          <button type="button" aria-pressed={expert} onClick={() => setExpert(true)}>Fachlich</button>
        </div>
      </header>

      <div role="status" className="sr-only">{announce}</div>

      <main className="layout">
        <section className="stage-col" aria-label="Mikroskopansicht">
          <canvas
            ref={stageRef}
            className="stage"
            role="img"
            aria-label={`Zelle im Querschnitt. ${snaps.map((s, i) => `${labels[i] ?? ''}: ${PHASE_TEXT[s.phase]}, relatives Volumen ${pct(s.V)}`).join('. ')}`}
          />
          <div className="transport">
            <button type="button" className="primary" onClick={() => setRunning((r) => !r)}>
              {running ? '⏸ Pause' : '▶ Start'}
            </button>
            <button type="button" onClick={resetRun}>⟲ Zurücksetzen</button>
            <button type="button" onClick={restoreDefaults}>Ausgangszustand</button>
            <button type="button" aria-pressed={washing} onClick={() => setWashing((w) => !w)}>
              {washing ? 'Lösung wieder einsetzen' : '💧 Mit Wasser spülen'}
            </button>
            <span className="clock" aria-label="Simulierte Zeit">t = {nf(1).format(time)} s</span>
          </div>

          <div className="chart-head">
            <div className="seg" role="group" aria-label="Diagrammgröße">
              {(Object.keys(QUANTITY_LABEL) as Quantity[]).map((k) => (
                <button key={k} type="button" aria-pressed={quantity === k} onClick={() => setQuantity(k)}>
                  {k === 'V' ? 'Volumen' : k === 'P' ? 'Turgor' : 'Ψ'}
                </button>
              ))}
            </div>
            <span className="chart-title">{QUANTITY_LABEL[quantity]}</span>
          </div>
          <canvas
            ref={chartRef}
            className="chart"
            role="img"
            aria-label={`Zeitverlauf: ${QUANTITY_LABEL[quantity]}. Aktuelle Werte stehen in der Messwerttabelle.`}
          />
          <ul className="legend">
            {snaps.map((_, i) => (
              <li key={i}>
                <svg width="34" height="10" aria-hidden="true">
                  <line x1="0" y1="5" x2="34" y2="5" stroke={SERIES_COLORS[i]} strokeWidth="3" strokeDasharray={SERIES_DASH[i]?.join(' ')} />
                </svg>
                {labels[i]}
              </li>
            ))}
          </ul>
        </section>

        <aside className="side">
          <section className="card" aria-labelledby="h-set">
            <h2 id="h-set">Experiment</h2>
            <div className="seg wide" role="group" aria-label="Modus">
              <button type="button" aria-pressed={mode === 'single'} onClick={() => setMode('single')}>Eine Zelle</button>
              <button type="button" aria-pressed={mode === 'compare'} onClick={() => setMode('compare')}>Vergleich (4 Zellen)</button>
            </div>
            <div className="field">
              <label htmlFor="solute" className="field-label">Gelöster Stoff in der Außenlösung</label>
              <select id="solute" value={solute} onChange={(e) => setSolute(e.target.value as Solute)}>
                {(Object.keys(SOLUTES) as Solute[]).map((k) => (
                  <option key={k} value={k}>{SOLUTES[k].label}</option>
                ))}
              </select>
              <p className="hint">
                {SOLUTES[solute].permeant
                  ? 'Glycerin dringt langsam in die Zelle ein: erst Plasmolyse, dann spontane Deplasmolyse.'
                  : 'Dieser Stoff kann die Membran nicht passieren.'}
              </p>
            </div>
            {mode === 'single' ? (
              <NumberField
                label="Konzentration der Außenlösung"
                value={cOut}
                min={0}
                max={1}
                step={0.01}
                unit="mol/L"
                hint={`Grenzplasmolyse bei ca. ${f2.format(gp)} mol/L (Modellwert).`}
                onChange={setCOut}
              />
            ) : (
              <p className="hint">Im Vergleich liegen die Zellen in 0, 0,5, 1 und 2 × c_GP (Grenzplasmolyse-Konzentration = {f2.format(gp)} mol/L).</p>
            )}
            <NumberField label="Temperatur" value={tempC} min={0} max={40} step={1} unit="°C" decimals={0} onChange={setTempC} />
            <NumberField label="Zellsaft-Osmolarität" value={cellOsm} min={0.1} max={0.6} step={0.01} unit="osmol/L" hint="Ändern setzt die Zelle zurück." onChange={setCellOsm} />
            <NumberField label="Wanddehnbarkeit: E-Modul ε" value={eps} min={2} max={50} step={1} unit="MPa" decimals={0} hint="Kleiner = dehnbarere Wand. Ändern setzt zurück." onChange={setEps} />
            <NumberField label="Simulationsgeschwindigkeit" value={speed} min={1} max={20} step={1} unit="×" decimals={0} onChange={setSpeed} />
            <label className="check">
              <input type="checkbox" checked={arrows} onChange={(e) => setArrows(e.target.checked)} />
              Wasser-Pfeile anzeigen
            </label>
          </section>

          <section className="card" aria-labelledby="h-meas">
            <h2 id="h-meas">Messwerte</h2>
            <div className="table-wrap">
              <table>
                <caption className="sr-only">Aktuelle Messwerte je Zelle</caption>
                <thead>
                  <tr>
                    <th scope="col">Größe</th>
                    {snaps.map((_, i) => (
                      <th key={i} scope="col">{mode === 'single' ? 'Zelle' : `Zelle ${i + 1}`}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr><th scope="row">Zustand</th>{snaps.map((s, i) => <td key={i}><strong>{PHASE_TEXT[s.phase]}</strong></td>)}</tr>
                  <tr><th scope="row">Außenlösung (mol/L)</th>{snaps.map((s, i) => <td key={i}>{f2.format(s.cOut)}</td>)}</tr>
                  <tr><th scope="row">Rel. Volumen</th>{snaps.map((s, i) => <td key={i}>{pct(s.V)}</td>)}</tr>
                  <tr><th scope="row">Plasmolysegrad</th>{snaps.map((s, i) => <td key={i}>{pct(s.degree)}</td>)}</tr>
                  <tr><th scope="row">Turgordruck P (MPa)</th>{snaps.map((s, i) => <td key={i}>{f3.format(s.P)}</td>)}</tr>
                  {expert ? (
                    <>
                      <tr><th scope="row">Ψs innen (MPa)</th>{snaps.map((s, i) => <td key={i}>{f3.format(s.psiS)}</td>)}</tr>
                      <tr><th scope="row">Ψ Zelle = Ψs + P (MPa)</th>{snaps.map((s, i) => <td key={i}>{f3.format(s.psi)}</td>)}</tr>
                      <tr><th scope="row">Ψ außen (MPa)</th>{snaps.map((s, i) => <td key={i}>{f3.format(s.psiOut)}</td>)}</tr>
                    </>
                  ) : null}
                </tbody>
              </table>
            </div>
            <p className="hint">Wasser strömt vom höheren zum niedrigeren Wasserpotenzial.</p>
          </section>

          <section className="card" aria-labelledby="h-info">
            <h2 id="h-info">Erklärung</h2>
            <details>
              <summary>Was passiert?</summary>
              <p>Ist die Außenlösung konzentrierter als der Zellsaft (hypertonisch), verliert die Zelle Wasser. Der Protoplast schrumpft und löst sich von der Zellwand: <strong>Plasmolyse</strong>. Im Wasser strömt Wasser ein, der Protoplast presst sich an die Wand, der Turgordruck steigt: <strong>Deplasmolyse</strong>.</p>
            </details>
            <details>
              <summary>Gleichungen (Modell)</summary>
              <ul>
                <li>Ψ = Ψs + P</li>
                <li>Ψs = −n · R · T (van 't Hoff, n in mol/m³)</li>
                <li>P = ε · (V/V₀ − 1) für V &gt; V₀, sonst 0</li>
                <li>dV/dt = k · (Ψ_außen − Ψ_Zelle)</li>
                <li>Numerik: Runge-Kutta 4, Schritt 0,05 s Modellzeit</li>
              </ul>
            </details>
            <details>
              <summary>Modellgrenzen</summary>
              <ul>
                <li>Ideale Lösungen: reale Saccharose-Lösungen weichen bei hohen Konzentrationen deutlich ab, NaCl nutzt i = 2 ohne Aktivitätskorrektur.</li>
                <li>Wand linear-elastisch, Turgor nur bei V &gt; V₀; im plasmolysierten Zustand wird P = 0 gesetzt.</li>
                <li>Die Wasserleitfähigkeit k und die Glycerin-Permeabilität sind didaktisch gewählt, damit der Ablauf in Sekunden sichtbar ist. Es sind keine Messwerte einer bestimmten Zelle.</li>
                <li>Die Form des Protoplasten (Abrundung der Ecken) ist eine didaktische Darstellung, keine Mechanikrechnung. Vakuole und Zytoplasma werden als ein Kompartiment behandelt.</li>
              </ul>
            </details>
            <details>
              <summary>Experimentieraufgaben</summary>
              <ul>
                <li>Bestimme die Konzentration der Grenzplasmolyse. Erhöhe c schrittweise und beobachte Turgor und Volumen.</li>
                <li>Vergleiche Saccharose und NaCl. Warum liegt die Grenzplasmolyse bei NaCl bei etwa der halben Konzentration?</li>
                <li>Plasmolysiere die Zelle und spüle dann mit Wasser. Wie ändern sich Volumen und Turgor?</li>
                <li>Wähle Glycerin bei 0,6 mol/L. Erkläre die spontane Deplasmolyse.</li>
                <li>Verändere die Wanddehnbarkeit. Wie ändert sich der maximale Turgor?</li>
              </ul>
            </details>
          </section>
        </aside>
      </main>
    </div>
  );
}