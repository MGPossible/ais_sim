# Plasmolyse und Deplasmolyse – Simulation

Interaktive Simulation der Osmose an einer Pflanzenzelle (Sek. I/II). Läuft rein im Browser.

## Funktionen
Start/Pause, Zurücksetzen, Ausgangszustand, Geschwindigkeit, Außenlösung (Saccharose, NaCl, Glycerin),
Temperatur, Zellsaft-Osmolarität, Wanddehnbarkeit, Spülen mit Wasser, Vergleich von 4 Zellen,
Messwerte (Einfach/Fachlich), Zeitdiagramm (V, P, Ψ), Erklärungen und Aufgaben.

## Technik
TypeScript, React 18, Vite 5, Canvas 2D, Vitest.

## Entwicklung
```bash
npm install
npm run dev
npm test
npm run build && npm run preview
```
Basis-Pfad: Standard `./` (funktioniert für Projekt-, Benutzerseiten und eigene Domain).
Optional: `VITE_BASE=/repo-name/ npm run build`.

## Deployment
GitHub → Settings → Pages → Source: **GitHub Actions**. Push auf `main` startet `.github/workflows/deploy.yml`.
URL: `https://BENUTZER.github.io/REPOSITORY/`

## Modell
Ψ = Ψs + P; Ψs = −n·R·T; P = ε·(V−1) für V>1; dV/dt = k·(Ψ_außen − Ψ_innen); Glycerin: dnP/dt = Ps·(c_außen − nP/V).
Integration: RK4, fester Schritt 0,05 s. Rechnung und Darstellung sind getrennt.

## Grenzen
Ideale Lösungen (van 't Hoff), linear-elastische Wand, ein Zellkompartiment, didaktische Werte für k und Ps,
didaktische Formdarstellung. Keine Messwerte einer konkreten Zelle.

## Quellen (Grundlagen, bitte vor Veröffentlichung selbst prüfen)
- Nobel, P. S.: Physicochemical and Environmental Plant Physiology (Wasserpotenzial, van-'t-Hoff-Beziehung)
- Taiz, Zeiger et al.: Plant Physiology and Development (Wasserpotenzial, Turgor, Zellwandelastizität)