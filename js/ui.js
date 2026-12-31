// Kleine Helfer, die beide Seiten der App benutzen.
import { centAusText, centAlsEingabe } from './format.js';

export const $ = (id) => document.getElementById(id);
export const ruhig = matchMedia('(prefers-reduced-motion: reduce)');

/** Kleines Hilfsmittel für DOM-Elemente. Text landet immer als Text, nie als HTML. */
export function el(tag, eigenschaften = {}, ...kinder) {
  const { klasse, ...rest } = eigenschaften;
  const e = Object.assign(document.createElement(tag), rest);
  if (klasse) e.className = klasse;
  e.append(...kinder.filter((k) => k != null));
  return e;
}
export function symbol(name) {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(NS, 'use');
  use.setAttribute('href', `#i-${name}`);
  svg.append(use);
  return svg;
}

/** Führt eine Änderung aus und sagt es, falls der Speicher sie ablehnt. */
export async function versuche(arbeit) {
  try { await arbeit(); return true; } catch (err) {
    console.error(err);
    toast(err?.name === 'QuotaExceededError' ? 'Der Speicher ist voll. Es wurde nichts geändert.' : 'Speichern hat nicht geklappt. Es wurde nichts geändert.');
    return false;
  }
}

let toastUhr;
export function toast(text, aktion, tun) {
  clearTimeout(toastUhr);
  $('toast-text').textContent = text;
  $('toast-aktion').hidden = !aktion;
  $('toast-aktion').textContent = aktion ?? '';
  $('toast-aktion').onclick = () => { toastWeg(); tun(); };
  $('toast').hidden = false;
  $('toast').animate({ opacity: [0, 1], ...(ruhig.matches ? {} : { transform: ['translateY(16px)', 'none'] }) }, { duration: 260, easing: 'cubic-bezier(.22,1,.36,1)' });
  toastUhr = setTimeout(toastWeg, 7000);
}
export function toastWeg() { clearTimeout(toastUhr); $('toast').hidden = true; }

/** Betragsfeld, das mit der Eingabe wächst und beim Verlassen einheitlich formatiert. */
export function betragBreite(feld) {
  feld.style.width = `${[...(feld.value || '0,00')].reduce((b, z) => b + (/\d/.test(z) ? 1 : 0.5), 0.1)}ch`;
}
export function richteBetragEin(feld) {
  feld.addEventListener('input', () => betragBreite(feld));
  feld.addEventListener('blur', () => {
    const cent = centAusText(feld.value);
    if (cent) { feld.value = centAlsEingabe(cent); betragBreite(feld); }
  });
}
export const betragFehler = (text) => (text.trim() ? 'Bitte einen Betrag wie 12,50 eingeben.' : 'Der Betrag fehlt noch.');
/** Zeigt oder löscht den Hinweis unter einem Feld. */
export function feldFehler(feld, text) {
  const p = $(feld.getAttribute('aria-describedby'));
  p.textContent = text;
  p.hidden = !text;
  feld.setAttribute('aria-invalid', Boolean(text));
}
