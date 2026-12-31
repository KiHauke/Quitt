// Rechnet mit Abos: nächste Abbuchung und Kosten.
import { heute } from './format.js';

/**
 * Nächster Termin ab heute (heute zählt mit), ausgehend von irgendeiner bekannten Abbuchung.
 * Gibt es den Tag in einem Monat nicht, zählt dessen letzter Tag: 31. Januar, 28. Februar, 31. März.
 */
export function naechsteAbbuchung({ abbuchung, rhythmus, tage }, jetzt = heute()) {
  if (!abbuchung) return null;
  const [j, m, t] = abbuchung.split('-').map(Number);
  const [hj, hm, ht] = jetzt.split('-').map(Number);
  if (rhythmus === 'tage') {
    // In UTC zählen, damit die Zeitumstellung keinen Tag verschiebt
    const vergangen = (Date.UTC(hj, hm - 1, ht) - Date.UTC(j, m - 1, t)) / 864e5;
    return heute(new Date(j, m - 1, t + Math.ceil(vergangen / tage) * tage));
  }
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

const proJahr = { monat: () => 12, jahr: () => 1, tage: (a) => 365 / a.tage };

/** Kosten aller Abos in Cent. Gerundet wird erst am Ende, nicht je Abo. */
export function kosten(abos) {
  const jahr = abos.reduce((s, a) => s + a.cent * proJahr[a.rhythmus](a), 0);
  return { jahr: Math.round(jahr), monat: Math.round(jahr / 12) };
}
