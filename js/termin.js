// Rechnet mit Abos: nächste Abbuchung und Kosten.
import { heute } from './format.js';

/**
 * Nächster Termin ab heute (heute zählt mit), ausgehend von irgendeiner bekannten Abbuchung.
 * Gibt es den Tag in einem Monat nicht, zählt dessen letzter Tag: 31. Januar, 28. Februar, 31. März.
 */
export function naechsteAbbuchung({ abbuchung, rhythmus }, jetzt = heute()) {
  if (!abbuchung) return null;
  const [j, m, t] = abbuchung.split('-').map(Number);
  const [hj, hm] = jetzt.split('-').map(Number);
  const schritt = rhythmus === 'jahr' ? 12 : 1;
  const termin = (n) => {
    const monat = m - 1 + n * schritt;
    const letzter = new Date(j, monat + 1, 0).getDate();
    return heute(new Date(j, monat, Math.min(t, letzter)));
  };
  let n = Math.floor(((hj - j) * 12 + (hm - m)) / schritt);
  while (termin(n) < jetzt) n++;
  return termin(n);
}

/** Kosten aller Abos in Cent. Gerundet wird erst am Ende, nicht je Abo. */
export function kosten(abos) {
  const jahr = abos.reduce((s, a) => s + a.cent * (a.rhythmus === 'jahr' ? 1 : 12), 0);
  return { jahr, monat: Math.round(jahr / 12) };
}
