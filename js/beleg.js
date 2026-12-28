// Nimmt ein Foto oder PDF an, verkleinert es zum Speichern und liest den Text. Alles läuft lokal.
import { leseBeleg } from './parser.js';

const lib = (pfad) => new URL(`../lib/${pfad}`, import.meta.url).href;

/** Datei → { name, typ, datei, bild, leinwand, text? } */
export async function ladeDatei(datei) {
  if (datei.type === 'application/pdf' || /\.pdf$/i.test(datei.name)) {
    const pdf = await oeffnePdf(datei);
    try {
      const seite = await pdf.getPage(1);
      const leinwand = await zeichneSeite(seite, 2000);
      let text = '';
      for (let n = 1; n <= Math.min(pdf.numPages, 5); n++) text += await textDerSeite(await pdf.getPage(n)) + '\n';
      return { name: datei.name, typ: 'application/pdf', datei: new Blob([datei], { type: 'application/pdf' }), bild: await alsJpeg(leinwand), leinwand, text };
    } finally { pdf.loadingTask.destroy(); }
  }
  const leinwand = await zeichneBild(datei);
  const bild = await alsJpeg(leinwand);
  return { name: datei.name.replace(/\.\w+$/, '') + '.jpg', typ: 'image/jpeg', datei: bild, bild, leinwand };
}

/** Liest den Beleg und liefert die erkannten Felder. */
export async function erkenne({ leinwand, text }, fortschritt) {
  // PDFs vom Computer enthalten den Text schon, dann ist keine Texterkennung nötig.
  if (text && text.replace(/\s/g, '').length > 40) return leseBeleg(text);
  await import(lib('tesseract/tesseract.min.js'));
  // createWorker meldet Ladefehler nur über errorHandler, sonst würde das Lesen ewig warten.
  const worker = await new Promise((ok, fehler) => globalThis.Tesseract.createWorker('deu', 1, {
    workerPath: lib('tesseract/worker.min.js'),
    corePath: lib('tesseract'),
    langPath: lib('tesseract'),
    workerBlobURL: false,
    cacheMethod: 'none', // übernimmt der Service Worker
    logger: (m) => { if (m.status === 'recognizing text') fortschritt(m.progress); },
    errorHandler: fehler,
  }).then(ok, fehler));
  try {
    const bild = await alsBlob(gleicheLichtAus(leinwand), 'image/png');
    // 6 = ein Textblock: hält Bezeichnung und Betrag in einer Zeile zusammen.
    // Fehlt der Betrag danach, sucht 11 nach verstreutem Text.
    const ergebnis = {};
    for (const modus of ['6', '11']) {
      await worker.setParameters({ tessedit_pageseg_mode: modus });
      const neu = leseBeleg((await worker.recognize(bild)).data.text);
      for (const k of Object.keys(neu)) ergebnis[k] ??= neu[k];
      if (ergebnis.cent) break;
    }
    return ergebnis;
  } finally { await worker.terminate(); }
}

export async function pdfSeiten(blob, zeige) {
  const pdf = await oeffnePdf(blob);
  try {
    for (let n = 1; n <= pdf.numPages; n++) zeige(await zeichneSeite(await pdf.getPage(n), 1800));
  } finally { pdf.loadingTask.destroy(); }
}

async function oeffnePdf(blob) {
  const pdfjs = await import(lib('pdfjs/pdf.min.mjs'));
  pdfjs.GlobalWorkerOptions.workerSrc = lib('pdfjs/pdf.worker.min.mjs');
  return pdfjs.getDocument({ data: await blob.arrayBuffer(), wasmUrl: lib('pdfjs/wasm/') }).promise;
}

async function zeichneSeite(seite, lang) {
  const roh = seite.getViewport({ scale: 1 });
  const viewport = seite.getViewport({ scale: lang / Math.max(roh.width, roh.height) });
  const canvas = neueLeinwand(viewport.width, viewport.height);
  await seite.render({ canvas, viewport }).promise;
  return canvas;
}

async function textDerSeite(seite) {
  const { items } = await seite.getTextContent();
  // Textstücke nach Höhe zu Zeilen zusammensetzen, damit Beschriftung und Betrag zusammenbleiben.
  const zeilen = [];
  for (const i of items) {
    if (!i.str?.trim()) continue;
    const [x, y] = [i.transform[4], i.transform[5]];
    let z = zeilen.find((k) => Math.abs(k.y - y) < 3);
    if (!z) zeilen.push(z = { y, teile: [] });
    z.teile.push([x, i.str]);
  }
  return zeilen.sort((a, b) => b.y - a.y).map((z) => z.teile.sort((a, b) => a[0] - b[0]).map((t) => t[1]).join(' ')).join('\n');
}

async function zeichneBild(datei) {
  const url = URL.createObjectURL(datei);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    // Höchstens rund 4 Megapixel: scharf genug zum Lesen, klein genug zum Speichern.
    const [b, h] = [img.naturalWidth, img.naturalHeight];
    const f = Math.min(1, Math.sqrt(4e6 / (b * h)), 4000 / Math.max(b, h));
    const canvas = neueLeinwand(b * f, h * f);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally { URL.revokeObjectURL(url); }
}

/** Graustufen, geteilt durch die örtliche Helligkeit: Schatten auf dem Foto verschwinden. */
function gleicheLichtAus(quelle) {
  const { width: b, height: h } = quelle;
  const klein = neueLeinwand(b / 40, h / 40);
  const kctx = klein.getContext('2d');
  kctx.imageSmoothingQuality = 'high';
  kctx.drawImage(quelle, 0, 0, klein.width, klein.height);
  const licht = neueLeinwand(b, h);
  const lctx = licht.getContext('2d', { willReadFrequently: true });
  lctx.imageSmoothingQuality = 'high';
  lctx.drawImage(klein, 0, 0, b, h);
  const hell = lctx.getImageData(0, 0, b, h).data;
  const ziel = neueLeinwand(b, h);
  const zctx = ziel.getContext('2d', { willReadFrequently: true });
  zctx.drawImage(quelle, 0, 0);
  const bild = zctx.getImageData(0, 0, b, h);
  const p = bild.data;
  const grau = (d, i) => d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
  for (let i = 0; i < p.length; i += 4) p[i] = p[i + 1] = p[i + 2] = (grau(p, i) / Math.max(24, grau(hell, i))) * 235;
  zctx.putImageData(bild, 0, 0);
  return ziel;
}

function neueLeinwand(b, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(b)); c.height = Math.max(1, Math.round(h));
  return c;
}
const alsBlob = (canvas, typ, guete) => new Promise((ok, fehler) => canvas.toBlob((b) => (b ? ok(b) : fehler(new Error('Bild konnte nicht umgewandelt werden'))), typ, guete));
const alsJpeg = (canvas) => alsBlob(canvas, 'image/jpeg', 0.82);
