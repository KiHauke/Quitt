// Speicher im Browser (IndexedDB). "eintraege" ist klein und wird beim Start ganz gelesen,
// "belege" enthält die Dateien und wird nur bei Bedarf geladen.
// "abos" enthält die Abonnements.
// Eintrag: { id, richtung, gegenstand, name, cent, datum, notiz, erstellt, beglichen, hatBeleg }
// Beleg:   { id, name, typ, datei: Blob, bild: Blob }
// Abo:     { id, name, cent, rhythmus: 'monat' | 'jahr' | 'tage', tage: Zahl | null, abbuchung: 'JJJJ-MM-TT' | null, notiz, erstellt }
const LAGER = { eintraege: 'id', belege: 'id', abos: 'id' };
let verbindung;
let blockiert = () => {};
/** Wird gerufen, wenn ein anderes Fenster die Aktualisierung der Datenbank aufhält. */
export const beiBlockade = (tun) => { blockiert = tun; };

function db() {
  return verbindung ??= new Promise((ok, fehler) => {
    const r = indexedDB.open('quitt', 2);
    r.onupgradeneeded = () => {
      // Nur Fehlendes anlegen, damit vorhandene Daten beim Aktualisieren bleiben.
      for (const [name, keyPath] of Object.entries(LAGER)) {
        if (!r.result.objectStoreNames.contains(name)) r.result.createObjectStore(name, { keyPath });
      }
    };
    r.onblocked = () => blockiert();
    r.onsuccess = () => {
      // Einer neueren Version in einem anderen Fenster Platz machen
      r.result.onversionchange = () => { r.result.close(); verbindung = null; };
      ok(r.result);
    };
    r.onerror = () => { verbindung = null; fehler(r.error); };
  });
}

async function tx(modus, arbeit) {
  const t = (await db()).transaction(Object.keys(LAGER), modus);
  return new Promise((ok, fehler) => {
    const r = arbeit(...Object.keys(LAGER).map((n) => t.objectStore(n)));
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
export const uebernimm = (eintraege, belege, abos) => tx('readwrite', (e, b, a) => {
  eintraege.forEach((x) => { e.put(x); if (!x.hatBeleg) b.delete(x.id); });
  belege.forEach((x) => b.put(x));
  abos.forEach((x) => a.put(x));
});

export const alleAbos = () => tx('readonly', (e, b, a) => a.getAll());
export const speichereAbo = (abo) => tx('readwrite', (e, b, a) => a.put(abo));
export const loescheAbo = (id) => tx('readwrite', (e, b, a) => a.delete(id));
