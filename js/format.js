const euro = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });
const tag = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'long', year: 'numeric' });
const kurz = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'short' });
const monat = new Intl.DateTimeFormat('de-DE', { month: 'long', year: 'numeric' });

// Beträge sind überall ganze Cent, damit beim Rechnen nichts gerundet wird.
export const geld = (cent) => euro.format(cent / 100);
export const vorzeichen = (richtung) => (richtung === 'forderung' ? '+' : '−');
export const geldMitZeichen = (e) => vorzeichen(e.richtung) + geld(e.cent);

// Tage werden als "JJJJ-MM-TT" in Ortszeit gespeichert.
const alsDatum = (iso) => { const [j, m, t] = iso.split('-').map(Number); return new Date(j, m - 1, t); };
export const datumLang = (iso) => tag.format(alsDatum(iso));
export const datumKurz = (iso) => kurz.format(alsDatum(iso));
export const datumMonat = (iso) => monat.format(alsDatum(iso));
export function heute(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** "1.234,5", "12.50", "7" → Cent. Ungültiges → null. */
export function centAusText(text) {
  let s = text.replace(/[\s€']/g, '');
  if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replaceAll('.', '');
  else if (s.includes(',')) s = s.replaceAll('.', '').replace(',', '.');
  if (!/^(\d+\.?\d{0,2}|\.\d{1,2})$/.test(s)) return null;
  const cent = Math.round(Number(s) * 100);
  return cent > 0 && cent < 1e11 ? cent : null;
}
export const centAlsEingabe = (cent) => (cent / 100).toLocaleString('de-DE', { minimumFractionDigits: 2 });
