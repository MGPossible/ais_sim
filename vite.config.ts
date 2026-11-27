import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// base './' funktioniert für Projektseiten (/REPO/), Benutzerseiten und eigene Domains.
// Optional überschreibbar: VITE_BASE=/mein-repo/ npm run build
export default defineConfig({
  base: process.env.VITE_BASE ?? './',
  plugins: [react()],
  test: { environment: 'node' },
});