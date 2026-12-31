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

test('Kosten', () => {
  assert.deepEqual(kosten([{ cent: 1399, rhythmus: 'monat' }, { cent: 8990, rhythmus: 'jahr' }]), { jahr: 25778, monat: 2148 });
  assert.deepEqual(kosten([]), { jahr: 0, monat: 0 });
});
