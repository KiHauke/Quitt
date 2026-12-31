# Quitt

**[App öffnen](https://kihauke.github.io/Quitt/)**

Zeigt auf einen Blick, wer dir Geld schuldet (Forderungen) und wem du Geld schuldest (Verbindlichkeiten).

- Summen der offenen Forderungen und Verbindlichkeiten, antippen filtert die Liste
- Beleg fotografieren oder als Bild oder PDF anhängen. Betrag, Datum und Händler werden ausgefüllt, wenn sie erkannt werden
- Eigener Tab für Abos (monatlich, jährlich oder alle paar Tage, zum Beispiel alle 28) mit Kosten pro Monat und Jahr und der nächsten Abbuchung
- Mit „Beglichen“ wandert ein Eintrag ins Archiv, mit „Rückgängig“ kommt er zurück
- Sicherung als Datei speichern und wieder laden
- Läuft offline und lässt sich auf den Home-Bildschirm legen

## Veröffentlichen mit GitHub Pages

1. Auf GitHub ein neues Repository anlegen, zum Beispiel `Quitt`.
2. **Add file → Upload files** wählen, den gesamten Inhalt dieses Ordners hineinziehen und mit **Commit changes** bestätigen. `index.html` muss auf der obersten Ebene liegen.
3. Unter **Settings → Pages** bei *Source* „Deploy from a branch“ wählen, dann `main` und `/ (root)`, und speichern.
4. Nach kurzer Zeit läuft die App unter `https://<dein-name>.github.io/Quitt/`. Groß- und Kleinschreibung zählt.

Im kostenlosen GitHub-Tarif braucht Pages ein öffentliches Repository. Öffentlich ist dann nur der Programmcode. Deine Einträge und Belege landen nie im Repository.

**iPhone:** Seite in Safari öffnen, *Teilen → Zum Home-Bildschirm*. Danach immer über das Symbol öffnen, denn die App auf dem Home-Bildschirm hat einen eigenen Speicher, getrennt von Safari.

## Daten

Alles liegt in der IndexedDB des Browsers, auch die Belege. Die Texterkennung läuft auf dem Gerät, und eine Content Security Policy verbietet Verbindungen zu fremden Servern. Geräte gleichen sich nicht ab. Eine Sicherung gibt es über das Menü oben rechts. Die Datei ist nicht verschlüsselt.

## Lokal starten

```
python3 -m http.server 8000
```

Dann `http://localhost:8000` öffnen. Ein Doppelklick auf `index.html` reicht nicht, weil Browser Module nur über einen Server laden. Tests: `node --test`.

## Aufbau

| Datei | Inhalt |
| --- | --- |
| `js/app.js` | Übersicht, Details, Formular, Sicherung |
| `js/beleg.js` | Foto und PDF einlesen, Texterkennung |
| `js/parser.js` | Betrag, Datum und Händler im Text finden |
| `js/blatt.js` | Blatt von unten mit Federbewegung |
| `js/abos.js` | Seite mit den Abos |
| `js/termin.js` | Nächste Abbuchung und Kosten berechnen |
| `js/ui.js` | Gemeinsame Helfer für die Oberfläche |
| `js/db.js` | Speicher |
| `sw.js` | Offline-Betrieb |

Es gibt keinen Build-Schritt. In `lib/` liegen [Tesseract.js](https://github.com/naptha/tesseract.js) und [PDF.js](https://github.com/mozilla/pdf.js), beide unter Apache-2.0.
