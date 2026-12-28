import * as db from './db.js';
import { Blatt } from './blatt.js';
import { ladeDatei, erkenne, pdfSeiten } from './beleg.js';
import {
  geld, geldMitZeichen, vorzeichen, datumLang, datumKurz, datumMonat, heute,
  centAusText, centAlsEingabe,
} from './format.js';

const $ = (id) => document.getElementById(id);
const ruhig = matchMedia('(prefers-reduced-motion: reduce)');

let eintraege = [];
let ansicht = 'offen';   // 'offen' | 'archiv'
let filter = null;       // null | 'forderung' | 'verbindlichkeit'

/** Kleines Hilfsmittel für DOM-Elemente. Text landet immer als Text, nie als HTML. */
function el(tag, eigenschaften = {}, ...kinder) {
  const { klasse, ...rest } = eigenschaften;
  const e = Object.assign(document.createElement(tag), rest);
  if (klasse) e.className = klasse;
  e.append(...kinder.filter((k) => k != null));
  return e;
}
function symbol(name) {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(NS, 'use');
  use.setAttribute('href', `#i-${name}`);
  svg.append(use);
  return svg;
}
const anzahl = (n) => (n === 1 ? '1 Eintrag' : `${n} Einträge`);
const finde = (id) => eintraege.find((e) => e.id === id);

/* ---------- Übersicht ---------- */

function zeichne() {
  const offen = eintraege.filter((e) => !e.beglichen);
  const summe = {};
  for (const r of ['forderung', 'verbindlichkeit']) {
    const teil = offen.filter((e) => e.richtung === r);
    summe[r] = teil.reduce((s, e) => s + e.cent, 0);
    $(`sum-${r}`).textContent = geld(summe[r]);
    $(`info-${r}`).textContent = teil.length ? anzahl(teil.length) : 'Nichts offen';
  }
  // Beide Beträge gleich groß, auch wenn einer länger ist
  document.querySelector('.summen').style.setProperty('--zeichen', Math.max(...Object.values(summe).map((c) => geld(c).length)));
  const saldo = summe.forderung - summe.verbindlichkeit;
  $('saldo').replaceChildren(...(!offen.length ? [eintraege.length ? 'Alles beglichen.' : '']
    : saldo === 0 ? ['Unterm Strich gleicht es sich aus.']
      : [`Unterm Strich ${saldo > 0 ? 'bekommst' : 'schuldest'} du `, el('b', { textContent: geld(Math.abs(saldo)) })]));

  document.querySelectorAll('[data-filter]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.filter === filter));
  document.querySelectorAll('[data-ansicht]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.ansicht === ansicht));

  const archiv = ansicht === 'archiv';
  const tagVon = (e) => (archiv ? e.beglichen : e.datum);
  const sichtbar = eintraege
    .filter((e) => Boolean(e.beglichen) === archiv && (!filter || e.richtung === filter))
    .sort((a, b) => tagVon(b).localeCompare(tagVon(a)) || b.erstellt - a.erstellt);

  const liste = $('liste');
  liste.className = ansicht;
  liste.replaceChildren();
  let gruppe, monat;
  for (const e of sichtbar) {
    const m = datumMonat(tagVon(e));
    if (m !== monat) {
      monat = m;
      gruppe = el('ul', { klasse: 'eintraege' });
      liste.append(el('h2', { klasse: 'monat', textContent: m }), gruppe);
    }
    gruppe.append(zeile(e, archiv));
  }
  if (!sichtbar.length) liste.append(leer(archiv));

  $('namen').replaceChildren(...[...new Set(eintraege.map((e) => e.name))].sort().map((n) => el('option', { value: n })));
}

function zeile(e, archiv) {
  const li = el('li', { klasse: 'eintrag' },
    el('button', { klasse: 'zeile', onclick: () => zeigeDetail(e.id) },
      el('span', {},
        el('span', { klasse: 'titel' }, el('b', { textContent: e.gegenstand }), el('small', { textContent: e.name })),
        el('span', { klasse: 'meta' }, archiv ? `Beglichen am ${datumKurz(e.beglichen)}` : datumKurz(e.datum), e.hatBeleg ? symbol('clip') : null)),
      el('span', { klasse: `betrag ${e.richtung === 'forderung' ? 'plus' : 'minus'}`, textContent: geldMitZeichen(e) })));
  li.dataset.id = e.id;
  if (!archiv) {
    const b = el('button', { klasse: 'begleichen', textContent: 'Beglichen', onclick: () => begleiche(e.id) });
    b.setAttribute('aria-label', `${e.gegenstand}, ${e.name}: als beglichen markieren`);
    li.append(b);
  }
  return li;
}

function leer(archiv) {
  const [titel, text] = archiv
    ? ['Das Archiv ist leer', 'Beglichene Einträge findest du hier wieder.']
    : filter ? ['Nichts offen', filter === 'forderung' ? 'Niemand schuldet dir gerade Geld.' : 'Du schuldest gerade niemandem Geld.']
      : eintraege.length ? ['Du bist quitt', 'Alle Einträge sind beglichen.']
        : ['Noch keine Einträge', 'Tippe auf „Neuer Eintrag“ und scanne einen Beleg oder trag den Betrag von Hand ein.'];
  return el('div', { klasse: 'leer' }, el('b', { textContent: titel }), text);
}

/** Zeichnet neu und lässt verbliebene Zeilen an ihren neuen Platz gleiten. */
function zeichneBewegt() {
  const zeilen = () => [...document.querySelectorAll('.eintrag')];
  const vorher = new Map(zeilen().map((z) => [z.dataset.id, z.getBoundingClientRect().top]));
  zeichne();
  for (const z of zeilen()) {
    const alt = vorher.get(z.dataset.id);
    if (ruhig.matches || alt == null) z.animate({ opacity: [0, 1] }, 220);
    else {
      const weg = alt - z.getBoundingClientRect().top;
      if (weg) z.animate({ transform: [`translateY(${weg}px)`, 'none'] }, { duration: 420, easing: 'cubic-bezier(.22,1,.36,1)' });
    }
  }
}

/* ---------- Änderungen ---------- */

async function sichere(eintrag, beleg) {
  await db.speichere(eintrag, beleg);
  eintraege = [...eintraege.filter((e) => e.id !== eintrag.id), eintrag];
  zeichneBewegt();
}

/** Führt eine Änderung aus und sagt es, falls der Speicher sie ablehnt. */
async function versuche(arbeit) {
  try { await arbeit(); return true; } catch (err) {
    console.error(err);
    toast(err?.name === 'QuotaExceededError' ? 'Der Speicher ist voll. Es wurde nichts geändert.' : 'Speichern hat nicht geklappt. Es wurde nichts geändert.');
    return false;
  }
}

async function begleiche(id) {
  const e = finde(id);
  if (!e || e.beglichen) return;
  await versuche(async () => {
    await sichere({ ...e, beglichen: heute() });
    navigator.vibrate?.(12);
    toast(`„${e.gegenstand}“ ist beglichen`, 'Rückgängig', () => oeffneWieder(id));
  });
}
async function oeffneWieder(id) {
  const e = finde(id);
  if (e) await versuche(() => sichere({ ...e, beglichen: null }));
}
async function loesche(id) {
  const e = finde(id);
  if (!e) return;
  await versuche(async () => {
    const beleg = await db.ladeBeleg(id);
    await db.loesche(id);
    eintraege = eintraege.filter((x) => x.id !== id);
    zeichneBewegt();
    toast(`„${e.gegenstand}“ ist gelöscht`, 'Rückgängig', () => versuche(() => sichere(e, beleg)));
  });
}

let toastUhr;
function toast(text, aktion, tun) {
  clearTimeout(toastUhr);
  $('toast-text').textContent = text;
  $('toast-aktion').hidden = !aktion;
  $('toast-aktion').textContent = aktion ?? '';
  $('toast-aktion').onclick = () => { toastWeg(); tun(); };
  $('toast').hidden = false;
  $('toast').animate({ opacity: [0, 1], ...(ruhig.matches ? {} : { transform: ['translateY(16px)', 'none'] }) }, { duration: 260, easing: 'cubic-bezier(.22,1,.36,1)' });
  toastUhr = setTimeout(toastWeg, 7000);
}
function toastWeg() { clearTimeout(toastUhr); $('toast').hidden = true; }

/* ---------- Details ---------- */

const detail = new Blatt($('dlg-detail'));
let detailId;
let detailBild;

async function zeigeDetail(id) {
  const e = finde(id);
  if (!e) return;
  detailId = id;
  const fordert = e.richtung === 'forderung';
  $('d-betrag').textContent = geldMitZeichen(e);
  $('d-betrag').className = `d-betrag ${fordert ? 'plus' : 'minus'}`;
  $('d-gegenstand').textContent = e.gegenstand;
  $('d-satz').textContent = e.beglichen
    ? (fordert ? `${e.name} hat dir das Geld gegeben` : `Du hast ${e.name} das Geld gegeben`)
    : (fordert ? `${e.name} schuldet dir das Geld` : `Du schuldest ${e.name} das Geld`);
  const feld = (t, d) => el('div', {}, el('dt', { textContent: t }), el('dd', { textContent: d }));
  $('d-felder').replaceChildren(...[
    feld('Art', fordert ? 'Forderung' : 'Verbindlichkeit'),
    feld('Datum', datumLang(e.datum)),
    e.beglichen && feld('Beglichen', datumLang(e.beglichen)),
    e.notiz && feld('Notiz', e.notiz),
  ].filter(Boolean));
  $('d-begleichen').textContent = e.beglichen ? 'Wieder öffnen' : 'Beglichen';
  $('d-beleg').hidden = !e.hatBeleg;
  const bild = $('d-beleg').querySelector('img');
  bild.removeAttribute('src');
  URL.revokeObjectURL(detailBild);
  detail.oeffne();
  if (e.hatBeleg) {
    const b = await db.ladeBeleg(id);
    if (b && detailId === id) bild.src = detailBild = URL.createObjectURL(b.bild);
  }
}
$('d-beleg').onclick = async () => { const b = await db.ladeBeleg(detailId); if (b) zeigeBeleg(b); };
$('d-bearbeiten').onclick = () => { const e = finde(detailId); detail.schliesse(); if (e) oeffneForm(e); };
$('d-begleichen').onclick = () => {
  const e = finde(detailId);
  detail.schliesse();
  if (e) (e.beglichen ? oeffneWieder : begleiche)(e.id);
};
$('d-loeschen').onclick = () => { detail.schliesse(); loesche(detailId); };

/* ---------- Beleg in voller Größe ---------- */

let betrachterUrls = [];
function zeigeBeleg(beleg) {
  const seiten = $('beleg-seiten');
  const url = URL.createObjectURL(beleg.datei);
  betrachterUrls.push(url);
  Object.assign($('beleg-sichern'), { href: url, download: beleg.name });
  seiten.replaceChildren();
  $('dlg-beleg').showModal();
  if (beleg.typ === 'application/pdf') {
    const halter = el('div');
    seiten.append(halter);
    pdfSeiten(beleg.datei, (canvas) => halter.append(canvas))
      .catch(() => halter.append('Das PDF lässt sich hier nicht anzeigen. Du kannst die Datei sichern und dann öffnen.'));
  } else seiten.append(el('img', { src: url, alt: 'Beleg' }));
}
document.querySelector('[data-schliessen]').onclick = () => $('dlg-beleg').close();
$('dlg-beleg').addEventListener('close', () => { betrachterUrls.forEach((u) => URL.revokeObjectURL(u)); betrachterUrls = []; $('beleg-seiten').replaceChildren(); });

/* ---------- Anlegen und bearbeiten ---------- */

const f = { betrag: $('f-betrag'), gegenstand: $('f-gegenstand'), name: $('f-name'), datum: $('f-datum'), notiz: $('f-notiz') };
// eintrag: bestehender Eintrag oder null · beleg: undefined = unverändert, null = entfernt, Objekt = neu
let form = {};
let lauf = 0; // zählt Scans, damit ein abgebrochener nichts mehr ausfüllt
let vorschauUrl;

const blattForm = new Blatt($('dlg-form'), {
  beimSchliessen() {
    if (form.gespeichert || !form.geaendert) return void lauf++;
    toast('Eintrag nicht gespeichert', 'Weiter bearbeiten', () => blattForm.oeffne());
  },
});
blattForm.beimZurueckholen = toastWeg;

async function oeffneForm(e = null) {
  lauf++;
  toastWeg();
  form = { eintrag: e, beleg: undefined, vonHand: new Set(e ? Object.keys(f) : []), geaendert: false };
  $('form-titel').textContent = e ? 'Bearbeiten' : 'Neuer Eintrag';
  f.betrag.value = e ? centAlsEingabe(e.cent) : '';
  f.gegenstand.value = e?.gegenstand ?? '';
  f.name.value = e?.name ?? '';
  f.datum.value = e?.datum ?? heute();
  f.notiz.value = e?.notiz ?? '';
  form.richtungVonHand = Boolean(e);
  setzeRichtung(e?.richtung ?? (filter || 'forderung'));
  betragBreite();
  ['betrag', 'gegenstand', 'name'].forEach((n) => fehler(n, ''));
  document.querySelectorAll('.erkannt').forEach((l) => l.classList.remove('erkannt'));
  zeigeVorschau(null);
  blattForm.oeffne();
  if (e?.hatBeleg) {
    const meiner = lauf;
    const b = await db.ladeBeleg(e.id);
    if (b && meiner === lauf) { zeigeVorschau(b); belegStatus('Beleg angehängt', b.name); }
  }
}

function setzeRichtung(r) {
  form.richtung = r;
  document.querySelectorAll('[data-richtung]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.richtung === r));
  $('vorzeichen').textContent = vorzeichen(r);
  document.querySelector('.betragfeld').classList.toggle('plus', r === 'forderung');
  document.querySelector('.betragfeld').classList.toggle('minus', r !== 'forderung');
}
const betragBreite = () => { f.betrag.style.width = `${[...(f.betrag.value || '0,00')].reduce((b, z) => b + (/\d/.test(z) ? 1 : 0.5), 0.1)}ch`; };

function fehler(name, text) {
  $(`fehler-${name}`).textContent = text;
  $(`fehler-${name}`).hidden = !text;
  f[name].setAttribute('aria-invalid', Boolean(text));
}

document.querySelectorAll('[data-richtung]').forEach((b) => {
  b.onclick = () => { form.richtungVonHand = form.geaendert = true; setzeRichtung(b.dataset.richtung); };
});
for (const [name, feld] of Object.entries(f)) {
  feld.addEventListener('input', () => {
    form.geaendert = true;
    if (feld.value) form.vonHand.add(name); else form.vonHand.delete(name);
    feld.closest('label').classList.remove('erkannt');
    if ($(`fehler-${name}`)) fehler(name, '');
    if (name === 'betrag') betragBreite();
  });
}
f.betrag.addEventListener('blur', () => {
  const cent = centAusText(f.betrag.value);
  if (cent) { f.betrag.value = centAlsEingabe(cent); betragBreite(); }
});

$('form').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  if (form.speichert) return;
  const cent = centAusText(f.betrag.value);
  const gegenstand = f.gegenstand.value.trim();
  const name = f.name.value.trim();
  fehler('betrag', cent ? '' : f.betrag.value.trim() ? 'Bitte einen Betrag wie 12,50 eingeben.' : 'Der Betrag fehlt noch.');
  fehler('gegenstand', gegenstand ? '' : 'Wofür ist das Geld?');
  fehler('name', name ? '' : form.richtung === 'forderung' ? 'Wer schuldet dir das Geld?' : 'Wem schuldest du das Geld?');
  const erstes = !cent ? f.betrag : !gegenstand ? f.gegenstand : !name ? f.name : null;
  if (erstes) return erstes.focus();

  const alt = form.eintrag;
  const neu = {
    id: alt?.id ?? crypto.randomUUID(),
    richtung: form.richtung, gegenstand, name, cent,
    datum: f.datum.value || heute(),
    notiz: f.notiz.value.trim(),
    erstellt: alt?.erstellt ?? Date.now(),
    beglichen: alt?.beglichen ?? null,
    hatBeleg: form.beleg === undefined ? Boolean(alt?.hatBeleg) : Boolean(form.beleg),
  };
  form.speichert = true;
  try {
    await db.speichere(neu, form.beleg);
  } catch (err) {
    console.error(err);
    return fehler('betrag', err?.name === 'QuotaExceededError' ? 'Der Speicher ist voll. Der Eintrag wurde nicht gespeichert.' : 'Speichern hat nicht geklappt. Bitte noch einmal versuchen.');
  } finally { form.speichert = false; }
  Object.assign(form, { eintrag: neu, gespeichert: true });
  eintraege = [...eintraege.filter((e) => e.id !== neu.id), neu];
  // Der neue Eintrag soll nach dem Speichern auch zu sehen sein.
  ansicht = neu.beglichen ? 'archiv' : 'offen';
  if (filter && filter !== neu.richtung) filter = null;
  document.activeElement?.blur();
  zeichneBewegt();
  blattForm.schliesse();
  navigator.storage?.persist?.(); // bittet den Browser, die Daten nicht automatisch zu löschen
});

/* ---------- Beleg scannen ---------- */

function zeigeVorschau(beleg) {
  URL.revokeObjectURL(vorschauUrl);
  form.vorschau = beleg;
  $('btn-scan').hidden = Boolean(beleg);
  $('belegkarte').hidden = !beleg;
  $('beleg-fortschritt').hidden = true;
  const img = $('beleg-ansehen').querySelector('img');
  if (beleg?.bild) img.src = vorschauUrl = URL.createObjectURL(beleg.bild);
  else img.removeAttribute('src');
}
function belegStatus(titel, hinweis = '') { $('beleg-status').textContent = titel; $('beleg-hinweis').textContent = hinweis; }

$('btn-scan').onclick = () => { $('f-datei').value = ''; $('f-datei').click(); };
$('beleg-ansehen').onclick = () => { if (form.vorschau?.datei) zeigeBeleg(form.vorschau); };
$('beleg-weg').onclick = () => { lauf++; form.beleg = null; form.geaendert = true; zeigeVorschau(null); $('btn-scan').focus(); };

$('f-datei').onchange = async () => {
  const datei = $('f-datei').files[0];
  if (!datei) return;
  const meiner = ++lauf;
  form.geaendert = true;
  zeigeVorschau({});
  belegStatus('Beleg wird geöffnet');
  let geladen;
  try { geladen = await ladeDatei(datei); } catch (err) {
    console.error(err);
    if (meiner !== lauf) return;
    zeigeVorschau({});
    return belegStatus('Datei nicht lesbar', 'Bitte ein Foto als JPG oder PNG oder ein PDF wählen.');
  }
  if (meiner !== lauf) return;
  const { name, typ, datei: blob, bild } = geladen;
  form.beleg = { name, typ, datei: blob, bild };
  zeigeVorschau(form.beleg);
  belegStatus('Beleg wird gelesen', 'Du kannst schon weiter ausfüllen.');
  $('beleg-fortschritt').hidden = false;
  $('beleg-fortschritt').value = 0;
  try {
    const erkannt = await erkenne(geladen, (p) => { if (meiner === lauf) $('beleg-fortschritt').value = p; });
    if (meiner !== lauf || form.gespeichert) return;
    const gefunden = fuelleAus(erkannt);
    if (gefunden.length) belegStatus('Beleg angehängt', `Erkannt: ${gefunden.join(', ')}. Bitte prüfen.`);
    else belegStatus('Beleg angehängt', 'Nichts erkannt. Bitte von Hand ausfüllen.');
  } catch (err) {
    console.error(err);
    if (meiner === lauf) belegStatus('Beleg angehängt', 'Der Text ließ sich nicht lesen. Bitte von Hand ausfüllen.');
  } finally { if (meiner === lauf) $('beleg-fortschritt').hidden = true; }
};

/** Trägt Erkanntes ein, aber nie über etwas, das von Hand eingegeben wurde. */
function fuelleAus(erkannt) {
  const gefunden = [];
  const setze = (name, wert, titel) => {
    if (!wert || form.vonHand.has(name)) return;
    f[name].value = wert;
    f[name].closest('label').classList.toggle('erkannt', name !== 'betrag' && name !== 'datum');
    if ($(`fehler-${name}`)) fehler(name, '');
    gefunden.push(titel);
  };
  setze('betrag', erkannt.cent && centAlsEingabe(erkannt.cent), 'Betrag');
  setze('gegenstand', erkannt.gegenstand, 'Gegenstand');
  setze('name', erkannt.name, 'Name');
  setze('datum', erkannt.datum, 'Datum');
  betragBreite();
  if (erkannt.richtung && !form.richtungVonHand) setzeRichtung(erkannt.richtung);
  return gefunden;
}

/* ---------- Sicherung ---------- */

const daten = new Blatt($('dlg-daten'));
$('btn-daten').onclick = () => { datenFehler(''); daten.oeffne(); };
const datenFehler = (t) => { $('daten-fehler').textContent = t; $('daten-fehler').hidden = !t; };

const alsText = (blob) => new Promise((ok, nein) => {
  const r = new FileReader();
  r.onload = () => ok(r.result); r.onerror = () => nein(r.error);
  r.readAsDataURL(blob);
});
function alsBlob(dataUrl) {
  const [, typ, inhalt] = dataUrl.match(/^data:(image\/jpeg|application\/pdf);base64,(.*)$/s);
  return new Blob([Uint8Array.from(atob(inhalt), (c) => c.charCodeAt(0))], { type: typ });
}

$('btn-export').onclick = async () => {
  datenFehler('');
  try {
    const belege = [];
    for (const b of await db.alleBelege()) belege.push({ ...b, datei: await alsText(b.datei), bild: await alsText(b.bild) });
    const inhalt = JSON.stringify({ app: 'quitt', version: 1, eintraege: await db.alleEintraege(), belege });
    const datei = new File([inhalt], `quitt-sicherung-${heute()}.json`, { type: 'application/json' });
    // Auf dem Handy über das Teilen-Menü, dort lässt sich die Datei z. B. in iCloud ablegen.
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [datei] })) {
      try { return await navigator.share({ files: [datei] }); } catch (err) { if (err.name === 'AbortError') return; }
    }
    const url = URL.createObjectURL(datei);
    el('a', { href: url, download: datei.name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (err) { console.error(err); datenFehler('Die Sicherung konnte nicht erstellt werden.'); }
};

$('btn-import').onclick = () => { $('f-import').value = ''; $('f-import').click(); };
$('f-import').onchange = async () => {
  const datei = $('f-import').files[0];
  if (!datei) return;
  datenFehler('');
  try {
    const s = JSON.parse(await datei.text());
    if (s.app !== 'quitt' || s.version !== 1) throw new Error('Keine Quitt-Sicherung');
    const belege = s.belege.map((b) => ({ id: String(b.id), name: String(b.name), typ: b.typ === 'application/pdf' ? b.typ : 'image/jpeg', datei: alsBlob(b.datei), bild: alsBlob(b.bild) }));
    const mitBeleg = new Set(belege.map((b) => b.id));
    const geprueft = s.eintraege.map((e) => pruefe(e, mitBeleg));
    const ids = new Set(geprueft.map((e) => e.id));
    await db.uebernimm(geprueft, belege.filter((b) => ids.has(b.id)));
    eintraege = await db.alleEintraege();
    zeichne();
    daten.schliesse();
    toast(`${anzahl(geprueft.length)} geladen`);
  } catch (err) {
    console.error(err);
    datenFehler(err?.name === 'QuotaExceededError' ? 'Der Speicher ist voll. Es wurde nichts geladen.' : 'Diese Datei ist keine gültige Quitt-Sicherung. Es wurde nichts geladen.');
  }
};
function pruefe(e, mitBeleg) {
  const tag = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
  const text = (t) => typeof t === 'string' && t.trim();
  if (!text(e.id) || !['forderung', 'verbindlichkeit'].includes(e.richtung) || !text(e.gegenstand) || !text(e.name)
    || !Number.isSafeInteger(e.cent) || e.cent <= 0 || !tag.test(e.datum) || (e.beglichen && !tag.test(e.beglichen))) throw new Error('Ungültiger Eintrag');
  return {
    id: e.id, richtung: e.richtung, gegenstand: e.gegenstand, name: e.name, cent: e.cent, datum: e.datum,
    notiz: String(e.notiz ?? ''), erstellt: Number(e.erstellt) || 0, beglichen: e.beglichen || null, hatBeleg: mitBeleg.has(e.id),
  };
}

/* ---------- Start ---------- */

$('btn-neu').onclick = () => oeffneForm();
document.querySelectorAll('[data-ansicht]').forEach((b) => { b.onclick = () => { ansicht = b.dataset.ansicht; zeichne(); }; });
document.querySelectorAll('[data-filter]').forEach((b) => { b.onclick = () => { filter = filter === b.dataset.filter ? null : b.dataset.filter; zeichneBewegt(); }; });

async function lade() {
  try { eintraege = await db.alleEintraege(); zeichne(); } catch (err) {
    console.error(err);
    $('liste').replaceChildren(el('div', { klasse: 'leer' }, el('b', { textContent: 'Kein Zugriff auf den Speicher' }), 'Der Browser blockiert das Speichern, zum Beispiel im privaten Modus. Bitte in einem normalen Fenster öffnen.'));
  }
}
lade();
// Falls die App in einem zweiten Fenster geändert wurde
document.addEventListener('visibilitychange', () => { if (!document.hidden) lade(); });

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(console.error);
