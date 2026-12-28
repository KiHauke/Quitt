// Liest Betrag, Datum und Händler aus dem Text eines deutschen Kassenbons oder einer Rechnung.
// Findet nur, was einigermaßen sicher ist. Alles andere bleibt leer.
const BETRAG = /(?<![\d.,])(\d{1,3}(?:\.\d{3})+|\d{1,6})\s?[,.]\s?(\d{2})(?!\d|\s?%|[.,]\d)/g;
const STARK = /zu\s?zahlen|zahl(ungs)?betrag|rechnungsbetrag|rechnungssumme|gesamt(betrag|summe|preis)|end(betrag|summe)/i;
const MITTEL = /\bs[uü][mn]{1,2}e\b|\bgesamt\b|\btotal\b/i;
const SCHWACH = /\bbetrag\b|\bbrutto\b|\bgirocard\b|\bec-?karte\b/i;
const NICHT = /zwischensumme|netto|mwst|\bust\b|steuer|rückgeld|gegeben|rabatt|erspar|gespart|punkte|trinkgeld|\btip\b/i;

const KETTEN = /\b(REWE|EDEKA|ALDI|LIDL|PENNY|NETTO|KAUFLAND|ROSSMANN|DM[- ]DROGERIE|MÜLLER|IKEA|OBI|BAUHAUS|HORNBACH|TOOM|HAGEBAU|MEDIA ?MARKT|SATURN|DECATHLON|SHELL|ARAL|ESSO|TOTAL ?ENERGIES|JET|TANKSTELLE|DEUTSCHE BAHN|MCDONALD'?S|BURGER KING|STARBUCKS|AMAZON|ZALANDO)\b/i;
const FIRMA = /^(.*?\b(?:GmbH(?: & Co\.? ?KGaA?)?|AG|KG|OHG|UG|GbR|e\. ?K\.|e\. ?V\.|SE|Ltd))(?=\W|$)/;
const KEIN_NAME = /rechnung|beleg|kassenbon|quittung|datum|kunde|seite|tel|www|http|@|straße|strasse|str\.|\d{5}|herrn?\b|frau\b|summe|eur|ust|steuer|willkommen|vielen dank|bon-?nr/i;

const MONATE = ['jan', 'feb', 'mär', 'apr', 'mai', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dez'];

export function leseBeleg(text, jetzt = new Date()) {
  const zeilen = text.normalize('NFC').split(/\n/).map((z) => z.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const alles = zeilen.join('\n');
  const bezahlt = /kartenzahlung|girocard|gegeben|rückgeld|bar bezahlt|betrag dankend/i.test(alles);
  const istRechnung = !bezahlt && /rechnung/i.test(alles) && /\bIBAN\b|zahlbar|überweis|zahlungsziel|fällig/i.test(alles);
  const haendler = findeHaendler(zeilen);
  const nummer = alles.match(/rechnungs?[\s-]*(?:nr|nummer|no)\b\.?\s*:?\s*([A-Z0-9][A-Z0-9/-]*\d[A-Z0-9/-]*)/i)?.[1];

  return {
    cent: findeBetrag(zeilen),
    datum: findeDatum(zeilen, jetzt),
    gegenstand: istRechnung ? `Rechnung${nummer ? ' ' + nummer : ''}` : haendler,
    // Wer eine offene Rechnung stellt, bekommt das Geld. Bei Kassenbons ist die Person nicht erkennbar.
    name: istRechnung ? haendler : null,
    richtung: istRechnung ? 'verbindlichkeit' : null,
  };
}

function betraege(zeile) {
  return [...zeile.matchAll(BETRAG)]
    .map((m) => Number(m[1].replaceAll('.', '')) * 100 + Number(m[2]))
    .filter((c) => c > 0);
}

function findeBetrag(zeilen) {
  let best = null;
  const alle = [];
  zeilen.forEach((roh, i) => {
    const z = roh.replace(/\b(inkl|incl|einschl)\w*\.?.*?(mwst|ust|steuer)\w*\.?/i, '');
    if (NICHT.test(z)) return;
    const hier = betraege(z);
    alle.push(...hier);
    const punkte = STARK.test(z) ? 3 : MITTEL.test(z) ? 2 : SCHWACH.test(z) ? 1 : 0;
    if (!punkte) return;
    // Manchmal steht der Betrag erst in der Zeile darunter.
    const naechste = zeilen[i + 1] ?? '';
    const cent = hier.at(-1) ?? (NICHT.test(naechste) ? undefined : betraege(naechste).at(-1));
    if (cent && (!best || punkte > best.punkte || (punkte === best.punkte && cent > best.cent))) best = { cent, punkte };
  });
  if (best) return best.cent;
  return alle.length ? Math.max(...alle) : null;
}

function findeDatum(zeilen, jetzt) {
  const treffer = [];
  for (const z of zeilen) {
    const daten = [];
    for (const m of z.matchAll(/(?<!\d)(\d{1,2})\s?[./-]\s?(\d{1,2})\s?[./-]\s?(20\d{2}|\d{2})(?!\d)/g)) daten.push([m[3], m[2], m[1]]);
    for (const m of z.matchAll(/(?<!\d)(20\d{2})-(\d{2})-(\d{2})(?!\d)/g)) daten.push([m[1], m[2], m[3]]);
    for (const m of z.matchAll(/(?<!\d)(\d{1,2})\.? (jan|feb|mär|apr|mai|jun|jul|aug|sep|okt|nov|dez)[a-zä]*\.? (20\d{2})/gi)) daten.push([m[3], MONATE.indexOf(m[2].toLowerCase()) + 1, m[1]]);
    for (const [j, m, t] of daten) {
      const jahr = Number(j) < 100 ? 2000 + Number(j) : Number(j);
      const d = new Date(jahr, m - 1, t);
      const echt = d.getMonth() === m - 1 && d.getDate() === Number(t);
      if (!echt || d > jetzt || jahr < jetzt.getFullYear() - 10) continue;
      const punkte = /rechnungsdatum|belegdatum/i.test(z) ? 2 : /liefer|leistung|fällig|zahlbar|geb/i.test(z) ? 0 : 1;
      treffer.push({ punkte, iso: `${jahr}-${String(m).padStart(2, '0')}-${String(t).padStart(2, '0')}` });
    }
  }
  return treffer.sort((a, b) => b.punkte - a.punkte)[0]?.iso ?? null;
}

function findeHaendler(zeilen) {
  const oben = zeilen.slice(0, 12);
  for (const z of oben) {
    const teil = z.split(/ [·•|–-] |, /)[0].match(FIRMA)?.[1];
    if (teil && teil.length > 4) return saeubere(teil);
  }
  for (const z of oben.slice(0, 6)) {
    const kette = z.match(KETTEN)?.[1];
    if (kette) return kette;
  }
  for (const z of oben.slice(0, 5)) {
    const buchstaben = (z.match(/\p{L}/gu) ?? []).length;
    if (buchstaben >= 4 && buchstaben / z.length > 0.75 && !KEIN_NAME.test(z)) return saeubere(z);
  }
  return null;
}
const saeubere = (s) => s.replace(/^[^\p{L}\d]+|[^\p{L}\d.)]+$/gu, '').slice(0, 60) || null;
