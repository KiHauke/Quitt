// Speicher im Browser (IndexedDB). "eintraege" ist klein und wird beim Start ganz gelesen,
// "belege" enthält die Dateien und wird nur bei Bedarf geladen.
// Eintrag: { id, richtung, gegenstand, name, cent, datum, notiz, erstellt, beglichen, hatBeleg }
// Beleg:   { id, name, typ, datei: Blob, bild: Blob }
let verbindung;

function db() {
  return verbindung ??= new Promise((ok, fehler) => {
    const r = indexedDB.open('quitt', 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('eintraege', { keyPath: 'id' });
      r.result.createObjectStore('belege', { keyPath: 'id' });
    };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => { verbindung = null; fehler(r.error); };
  });
}

async function tx(modus, arbeit) {
  const t = (await db()).transaction(['eintraege', 'belege'], modus);
  return new Promise((ok, fehler) => {
    const r = arbeit(t.objectStore('eintraege'), t.objectStore('belege'));
    t.oncomplete = () => ok(r?.result);
    t.onabort = t.onerror = () => fehler(t.error);
  });
}

export const alleEintraege = () => tx('readonly', (e) => e.getAll());
export const alleBelege = () => tx('readonly', (_, b) => b.getAll());
export const ladeBeleg = (id) => tx('readonly', (_, b) => b.get(id));

/** beleg: Objekt = speichern, null = entfernen, undefined = unverändert lassen */
export const speichere = (eintrag, beleg) => tx('readwrite', (e, b) => {
  e.put(eintrag);
  if (beleg) b.put({ ...beleg, id: eintrag.id });
  else if (beleg === null) b.delete(eintrag.id);
});
export const loesche = (id) => tx('readwrite', (e, b) => { e.delete(id); b.delete(id); });
/** Alles oder nichts: bricht ein Eintrag ab, wird keiner übernommen. */
export const uebernimm = (eintraege, belege) => tx('readwrite', (e, b) => {
  eintraege.forEach((x) => { e.put(x); if (!x.hatBeleg) b.delete(x.id); });
  belege.forEach((x) => b.put(x));
});
