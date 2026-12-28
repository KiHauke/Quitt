import test from 'node:test';
import assert from 'node:assert/strict';
import { leseBeleg } from '../js/parser.js';
import { centAusText } from '../js/format.js';

const jetzt = new Date(2026, 11, 28);

test('Kassenbon', () => {
  const r = leseBeleg(`REWE Markt GmbH
Hauptstr. 12
20095 Hamburg
UID Nr.: DE812706034
EUR
BIO MILCH 1,29 B
KAFFEE 7,99 B
2 Stk x 0,99
SUMME EUR 11,26
Geg. Mastercard EUR 11,26
Datum: 23.12.2026 Uhrzeit: 18:04
Steuer % Netto Steuer Brutto
B= 7,0% 10,52 0,74 11,26`, jetzt);
  assert.deepEqual(r, { cent: 1126, datum: '2026-12-23', gegenstand: 'REWE Markt GmbH', name: null, richtung: null });
});

test('Barzahlung: gegebener Betrag ist nicht die Summe', () => {
  const r = leseBeleg('Trattoria Roma\nZwischensumme 40,00\nGesamt 42,50\nBar gegeben 50,00\nRückgeld 7,50\n01.12.26 20:15', jetzt);
  assert.equal(r.cent, 4250);
  assert.equal(r.datum, '2026-12-01');
  assert.equal(r.gegenstand, 'Trattoria Roma');
});

test('Offene Rechnung wird zur Verbindlichkeit', () => {
  const r = leseBeleg(`Malerbetrieb Muster GmbH · Musterweg 3 · 20095 Hamburg
Rechnung
Rechnungsnummer: RE-2026-118
Rechnungsdatum: 3. Dezember 2026
Leistungsdatum: 28.11.2026
Nettobetrag 1.000,00 €
zzgl. 19% USt 190,00 €
Rechnungsbetrag inkl. USt 1.190,00 €
Zahlbar bis 17.12.2026 auf IBAN DE00 0000`, jetzt);
  assert.deepEqual(r, { cent: 119000, datum: '2026-12-03', gegenstand: 'Rechnung RE-2026-118', name: 'Malerbetrieb Muster GmbH', richtung: 'verbindlichkeit' });
});

test('Betrag in der Folgezeile, Unsinn ergibt nichts', () => {
  assert.equal(leseBeleg('Zu zahlen\n19,90 €', jetzt).cent, 1990);
  assert.deepEqual(leseBeleg('~~ |', jetzt), { cent: null, datum: null, gegenstand: null, name: null, richtung: null });
  assert.equal(leseBeleg('Datum 31.02.2026', jetzt).datum, null);
});

test('Beträge aus der Eingabe', () => {
  for (const [ein, aus] of [['12,5', 1250], ['1.234,56', 123456], ['12.50', 1250], ['1.234', 123400], ['7', 700], ['0', null], ['abc', null], ['1,234', null], ['-5', null], ['19,99 €', 1999]]) {
    assert.equal(centAusText(ein), aus, ein);
  }
});
