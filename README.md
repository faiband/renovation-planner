# renovation-planner

Bauprogramm EFH – App to plan a house renovation.

Web-App zum Planen, wann welcher Handwerker welche Arbeit in welchem Raum ausführt.
Kein Build und keine Installation nötig: `index.html` im Browser öffnen (Doppelklick genügt).

## Daten
**Keine Projektdaten im Repository:** Excel-Dateien und `data/seed.js` sind per `.gitignore` ausgeschlossen.
Beim ersten Start ist die App leer → *Excel importieren*.

- Ausgangsdaten stammen aus `Bauprogramm.xlsx` (Blatt *Pflichtenheft*: Raum / Handwerker / Arbeiten).
  Jede Zeile einer «Arbeiten»-Zelle wird eine eigene Tätigkeit (Dauer 1 Arbeitstag, ungeplant).
- Die Planung wird automatisch im Browser gespeichert (localStorage). Zum Sichern oder Weitergeben:
  Menü ☰ → *Planung sichern (.json)* bzw. *Planung laden*.
- Excel geändert? Menü ☰ → *Excel importieren*. Bestehende Tätigkeiten behalten ihre Planung,
  neue kommen ungeplant dazu.
- Optional: `python3 tools/excel_to_seed.py` erzeugt lokal `data/seed.js` (Startdaten für einen leeren Browser, wird nicht committet).

## Bedienung
- **Zeitplan**: Doppelklick in die Zeitachse plant eine Tätigkeit an diesem Tag ein. Balken ziehen = verschieben,
  rechten Rand ziehen = Dauer ändern, Klick = bearbeiten. Gruppierung nach Raum oder Handwerker.
- **Tabelle**: alle Felder direkt editierbar und sortierbar.
- **Handwerker**: Einsatzplan pro Firma, zum Drucken oder als PDF zum Versenden.
- Dauer zählt in Arbeitstagen (Mo–Fr). Ein Start am Wochenende rutscht auf den nächsten Montag.
- ⚠ = Handwerker doppelt belegt, ◐ = mehrere Handwerker gleichzeitig im selben Raum.
- Rückgängig ⌘Z / Wiederholen ⇧⌘Z, neue Tätigkeit: Taste N.
