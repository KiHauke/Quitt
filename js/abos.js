// Zweite Seite: monatliche und jährliche Abos mit einer Übersicht der Kosten.
import * as db from './db.js';
import { Blatt } from './blatt.js';
import { naechsteAbbuchung, kosten } from './termin.js';
import { geld, datumKurz, heute, centAusText, centAlsEingabe } from './format.js';
import { $, el, versuche, toast, toastWeg, betragBreite, richteBetragEin, betragFehler, feldFehler } from './ui.js';

let abos = [];

export async function ladeAbos() { abos = await db.alleAbos(); zeichne(); }

/* ---------- Übersicht ---------- */

function zeichne() {
  const { monat, jahr } = kosten(abos);
  $('abo-monat').textContent = geld(monat);
  $('abo-jahr').textContent = geld(jahr);
  $('abo-summen').style.setProperty('--zeichen', geld(jahr).length);
  $('abo-anzahl').textContent = abos.length === 1 ? '1 Abo' : `${abos.length} Abos`;

  const mitTermin = abos.map((abo) => ({ abo, termin: naechsteAbbuchung(abo) }));
  const kommend = mitTermin.filter((x) => x.termin).sort((a, b) => a.termin.localeCompare(b.termin))[0];
  $('abo-naechste').replaceChildren(...(kommend
    ? [`Als Nächstes: ${kommend.abo.name} ${wann(kommend.termin)}, `, el('b', { textContent: geld(kommend.abo.cent) })] : []));

  const liste = $('abo-liste');
  liste.replaceChildren();
  for (const [rhythmus, titel, einheit] of [['monat', 'Monatlich', 'im Monat'], ['jahr', 'Jährlich', 'im Jahr']]) {
    const teil = mitTermin.filter((x) => x.abo.rhythmus === rhythmus)
      .sort((a, b) => (a.termin ?? '9').localeCompare(b.termin ?? '9') || a.abo.name.localeCompare(b.abo.name, 'de'));
    if (!teil.length) continue;
    const summe = teil.reduce((s, x) => s + x.abo.cent, 0);
    liste.append(
      el('h2', { klasse: 'monat gruppe' }, titel, el('span', { textContent: `${geld(summe)} ${einheit}` })),
      el('ul', { klasse: 'eintraege' }, ...teil.map(zeile)));
  }
  if (!abos.length) {
    liste.append(el('div', { klasse: 'leer' }, el('b', { textContent: 'Noch keine Abos' }),
      'Tippe unten auf das Plus und trag ein, was regelmäßig abgebucht wird, zum Beispiel Handyvertrag oder Streaming.'));
  }
}

const wann = (termin) => (termin === heute() ? 'heute' : `am ${datumKurz(termin)}`);

function zeile({ abo, termin }) {
  const info = [
    termin ? `Abbuchung ${wann(termin)}` : null,
    abo.rhythmus === 'jahr' ? `${geld(Math.round(abo.cent / 12))}/Monat` : null,
  ].filter(Boolean).join(' · ');
  return el('li', { klasse: 'eintrag' },
    el('button', { klasse: 'zeile', onclick: () => oeffne(abo) },
      el('span', {}, el('span', { klasse: 'titel' }, el('b', { textContent: abo.name })), el('span', { klasse: 'meta', textContent: info })),
      el('span', { klasse: 'betrag minus', textContent: `−${geld(abo.cent)}` })));
}

/* ---------- Anlegen und bearbeiten ---------- */

const f = { betrag: $('a-betrag'), name: $('a-name'), abbuchung: $('a-abbuchung'), notiz: $('a-notiz') };
let form = {};

const blatt = new Blatt($('dlg-abo'), {
  beimSchliessen() {
    if (!form.fertig && form.geaendert) toast('Abo nicht gespeichert', 'Weiter bearbeiten', () => blatt.oeffne());
  },
});
blatt.beimZurueckholen = toastWeg;

export const neuesAbo = () => oeffne(null);

function oeffne(abo) {
  toastWeg();
  form = { abo, geaendert: false };
  $('abo-titel').textContent = abo ? 'Bearbeiten' : 'Neues Abo';
  $('abo-loeschen').hidden = !abo;
  f.betrag.value = abo ? centAlsEingabe(abo.cent) : '';
  f.name.value = abo?.name ?? '';
  f.abbuchung.value = abo?.abbuchung ?? '';
  f.notiz.value = abo?.notiz ?? '';
  setzeRhythmus(abo?.rhythmus ?? 'monat');
  betragBreite(f.betrag);
  feldFehler(f.betrag, ''); feldFehler(f.name, '');
  blatt.oeffne();
}

function setzeRhythmus(r) {
  form.rhythmus = r;
  document.querySelectorAll('[data-rhythmus]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.rhythmus === r));
}
document.querySelectorAll('[data-rhythmus]').forEach((b) => { b.onclick = () => { form.geaendert = true; setzeRhythmus(b.dataset.rhythmus); }; });

richteBetragEin(f.betrag);
for (const feld of Object.values(f)) {
  feld.addEventListener('input', () => {
    form.geaendert = true;
    if (feld.hasAttribute('aria-describedby')) feldFehler(feld, '');
  });
}

$('abo-form').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  if (form.speichert) return;
  const cent = centAusText(f.betrag.value);
  const name = f.name.value.trim();
  feldFehler(f.betrag, cent ? '' : betragFehler(f.betrag.value));
  feldFehler(f.name, name ? '' : 'Wie heißt das Abo?');
  if (!cent) return f.betrag.focus();
  if (!name) return f.name.focus();
  const neu = {
    id: form.abo?.id ?? crypto.randomUUID(),
    name, cent, rhythmus: form.rhythmus,
    abbuchung: f.abbuchung.value || null,
    notiz: f.notiz.value.trim(),
    erstellt: form.abo?.erstellt ?? Date.now(),
  };
  form.speichert = true;
  try { await db.speichereAbo(neu); } catch (err) {
    console.error(err);
    return feldFehler(f.betrag, 'Speichern hat nicht geklappt. Bitte noch einmal versuchen.');
  } finally { form.speichert = false; }
  Object.assign(form, { abo: neu, fertig: true });
  abos = [...abos.filter((a) => a.id !== neu.id), neu];
  document.activeElement?.blur();
  zeichne();
  blatt.schliesse();
  navigator.storage?.persist?.();
});

$('abo-loeschen').onclick = () => {
  const { abo } = form;
  if (!abo || form.fertig) return;
  versuche(async () => {
    await db.loescheAbo(abo.id);
    form.fertig = true;
    abos = abos.filter((a) => a.id !== abo.id);
    zeichne();
    blatt.schliesse();
    toast(`„${abo.name}“ ist gelöscht`, 'Rückgängig', () => versuche(async () => {
      await db.speichereAbo(abo);
      abos = [...abos, abo];
      zeichne();
    }));
  });
};

/** Prüft ein Abo aus einer Sicherungsdatei. */
export function pruefeAbo(a) {
  const text = (t) => typeof t === 'string' && t.trim();
  if (!text(a.id) || !text(a.name) || !Number.isSafeInteger(a.cent) || a.cent <= 0 || !['monat', 'jahr'].includes(a.rhythmus)
    || (a.abbuchung && !/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(a.abbuchung))) throw new Error('Ungültiges Abo');
  return { id: a.id, name: a.name, cent: a.cent, rhythmus: a.rhythmus, abbuchung: a.abbuchung || null, notiz: String(a.notiz ?? ''), erstellt: Number(a.erstellt) || 0 };
}
