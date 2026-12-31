import test from 'node:test';
import assert from 'node:assert/strict';
import { naechsteAbbuchung, kosten } from '../js/termin.js';

test('Nächste Abbuchung', () => {
  const faelle = [
    ['2026-12-03', 'monat', '2026-12-28', '2027-01-03'],
    ['2026-12-28', 'monat', '2026-12-28', '2026-12-28'],
    ['2026-01-31', 'monat', '2026-02-10', '2026-02-28'],
    ['2026-01-31', 'monat', '2026-03-01', '2026-03-31'],
    ['2027-05-15', 'monat', '2026-12-28', '2027-01-15'],
    ['2024-02-29', 'jahr', '2026-12-28', '2027-02-28'],
    ['2024-02-29', 'jahr', '2027-12-01', '2028-02-29'],
    ['2020-12-27', 'jahr', '2026-12-28', '2027-12-27'],
    ['2028-03-01', 'jahr', '2026-12-28', '2027-03-01'],
    [null, 'monat', '2026-12-28', null],
  ];
  for (const [abbuchung, rhythmus, jetzt, soll] of faelle) assert.equal(naechsteAbbuchung({ abbuchung, rhythmus }, jetzt), soll, `${abbuchung} ${rhythmus} ab ${jetzt}`);
});

test('Abstand in Tagen', () => {
  const faelle = [
    ['2026-12-03', 28, '2026-12-31', '2026-12-31'],
    ['2026-12-04', 28, '2026-12-31', '2027-01-01'],
    ['2026-12-03', 28, '2027-01-01', '2027-01-28'],
    ['2027-03-14', 28, '2027-04-01', '2027-04-11'], // über die Zeitumstellung
    ['2027-02-10', 28, '2026-12-31', '2027-01-13'],
    ['2026-12-31', 1, '2026-12-31', '2026-12-31'],
  ];
  for (const [abbuchung, tage, jetzt, soll] of faelle) assert.equal(naechsteAbbuchung({ abbuchung, rhythmus: 'tage', tage }, jetzt), soll, `${abbuchung} alle ${tage} ab ${jetzt}`);
  // 9,99 € alle 28 Tage sind gut 13 Abbuchungen im Jahr
  assert.deepEqual(kosten([{ cent: 999, rhythmus: 'tage', tage: 28 }]), { jahr: 13023, monat: 1085 });
});

test('Kosten', () => {
  assert.deepEqual(kosten([{ cent: 1399, rhythmus: 'monat' }, { cent: 8990, rhythmus: 'jahr' }]), { jahr: 25778, monat: 2148 });
  assert.deepEqual(kosten([]), { jahr: 0, monat: 0 });
});
