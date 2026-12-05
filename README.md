# renovation-planner

Bauprogramm EFH – App to plan a house renovation.

Web-App zum Planen, wann welcher Handwerker welche Arbeit in welchem Raum ausführt.
Kein Build und keine Installation nötig: `index.html` im Browser öffnen (Doppelklick genügt).

## Daten
**Keine Projektdaten im Repository:** Excel-Dateien, `data/seed.js`, der Ordner `daten/` und alle `*.json`
sind per `.gitignore` ausgeschlossen. Beim ersten Start ist die App leer → *Excel importieren*.

### Speicherung in eine JSON-Datei (Chrome / Edge)
- Oben rechts auf **💾 Datendatei wählen…** → *Neue Datei anlegen* und z.B. `daten/bauprogramm.json`
  im Projektordner wählen (oder *Bestehende Datei öffnen*).
- Jede Änderung wird danach automatisch in diese Datei geschrieben (Status: ✓ bauprogramm.json · Uhrzeit).
- Die App merkt sich die Datei. Nach einem Browser-Neustart einmal **Datei freigeben & laden** klicken.
- Wird die Datei anderswo geändert (z.B. in einem zweiten Fenster), lädt die App sie beim Zurückkehren neu.
- Zusätzlich hält der Browser eine Kopie (localStorage) als Zwischenspeicher.
- Andere Browser (Firefox, Safari) speichern nur im Browser – dort über ☰ → *Kopie herunterladen* sichern.

- Ausgangsdaten stammen aus `Bauprogramm.xlsx` (Blatt *Pflichtenheft*: Raum / Handwerker / Arbeiten).
  Jede Zeile einer «Arbeiten»-Zelle wird eine eigene Tätigkeit (Dauer 1 Arbeitstag, ungeplant).
- Einmalige Kopie zum Weitergeben: Menü ☰ → *Kopie herunterladen (.json)* bzw. *Kopie einlesen*.
- Excel geändert? Menü ☰ → *Excel importieren*. Bestehende Tätigkeiten behalten ihre Planung,
  neue kommen ungeplant dazu.
- Optional: `python3 tools/excel_to_seed.py` erzeugt lokal `data/seed.js` (Startdaten für einen leeren Browser, wird nicht committet).

## Bedienung
- **Zeitplan**: Doppelklick in die Zeitachse plant eine Tätigkeit an diesem Tag ein. Balken ziehen = verschieben,
  rechten Rand ziehen = Dauer ändern, Klick = bearbeiten. Gruppierung nach Raum oder Handwerker.
- **Tabelle**: alle Felder direkt editierbar und sortierbar.
- **Handwerker**: Einsatzplan pro Firma, zum Drucken oder als PDF zum Versenden.
- Dauer zählt in Arbeitstagen (Mo–Fr ohne Feiertage). Ein Start am Wochenende oder Feiertag rutscht auf den nächsten Arbeitstag,
  Tätigkeiten über einen Feiertag hinweg verlängern sich um diesen Tag.
- Feiertage Kanton Luzern (jedes Jahr automatisch berechnet, gelb markiert): Neujahr, Berchtoldstag, Karfreitag,
  Ostermontag, Auffahrt, Pfingstmontag, Fronleichnam, Bundesfeier, Mariä Himmelfahrt, Allerheiligen,
  Mariä Empfängnis, Weihnachten, Stephanstag.
- ⚠ = Handwerker in mehr Räumen gleichzeitig eingeplant, als er Equipen hat; ◐ = mehrere Handwerker gleichzeitig im selben Raum.
- **Equipen** pro Handwerker (Ansicht *Handwerker*): Anzahl Räume, in denen er am selben Tag arbeiten kann (Standard 1).
- Rückgängig ⌘Z / Wiederholen ⇧⌘Z, neue Tätigkeit: Taste N.
