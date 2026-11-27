const cache = new Map<number, Intl.NumberFormat>();

export function nf(decimals: number): Intl.NumberFormat {
  let f = cache.get(decimals);
  if (!f) {
    f = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 0, maximumFractionDigits: decimals });
    cache.set(decimals, f);
  }
  return f;
}

/** Akzeptiert Komma und Punkt als Dezimaltrenner. */
export function parseDe(raw: string): number {
  const t = raw.trim().replace(/\s/g, '').replace(',', '.');
  if (t === '' || t === '-' || t === '.') return NaN;
  return Number(t);
}