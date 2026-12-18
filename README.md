# FraudSimulator

Simuliert den Verlauf eines Betrugsnetzwerks im Browser: Eine organisierte Gruppe holt Männer mit einem Bus in Rumänien ab, fährt nach München, Berlin und Düsseldorf und wieder zurück („Roundtrip“). In jeder Stadt gehen die Personen zu Anlaufstellen, am Ende steht jeweils Geld.

Hervorgegangen aus dem Szenario „Betrugs-Roundtrip“ in Flowtomation (becherarbeit-svg/flusssim, PR 4), jetzt eigenständig und ohne Bot-, BPMN- und Prozessautomatisierungs-Teile.

## Modell

- **Fälle sind Personen.** Jede Woche (einstellbar) fährt ein Bus mit 40 Personen in Rumänien ab, Montag 10 Uhr.
- **Knoten sind Städte.** In jeder Stadt suchen sich die Ankommenden eine Anlaufstelle. Die sechs Betrugsarten:

  | Betrugsart | Anlaufstelle | Annahme € je Fall | fällt auf |
  |---|---|---:|---:|
  | Schwarzarbeit (kurze Scheinanstellung) | Baustelle | 1.500 | 5 % |
  | Arbeitslosmeldung nach On-off-Anstellung | Arbeitsagentur | 1.200 | 8 % |
  | Kindergeld mit gefälschten Geburtsurkunden | Familienkasse | 3.000 | 10 % |
  | Arzneimittel (erschlichene Rezepte, Weiterverkauf) | Arztpraxis | 800 | 4 % |
  | Reha-Hilfsmittel auf Rezept, dann Verkauf | Sanitätshaus | 1.000 | 4 % |
  | Diebstahl | Geschäfte | 400 | 10 % |

- **Ergebnis ist Geld.** Jeder erfolgreiche Fall bringt den eingestellten Betrag. Ausgewertet wird je Betrugsart, je Stadt und im Zeitverlauf.
- **Aufdeckung:** Ein Teil der Personen fällt an jeder Anlaufstelle auf und geht in die Ermittlung der Stadt. Wer auffällt, fährt nicht weiter.
- **Fester Busfahrplan:** Aus jeder Stadt geht es zu einer festen Zeit weiter (Standard: Sonntag 20 Uhr). Wer bis dahin nicht fertig ist, wartet auf den nächsten Bus. Ämter arbeiten nur werktags von 8 bis 16 Uhr.

Alle Zahlen sind Annahmen zum Ausprobieren, keine amtlichen Werte. Sie lassen sich unter „Annahmen“ ändern und werden im Browser gespeichert. Das Modell bleibt auf der Ebene von Abläufen und Größenordnungen.

## Bedienung

- **▶ Abspielen:** zeigt einen Lauf als Animation auf der Karte (Busse, Personen je Anlaufstelle, aufgefallene Personen, Geld in der Kasse).
- **⏩ Ergebnis:** rechnet 10 Läufe ohne Animation und zeigt Mittelwert sowie kleinsten und größten Wert.
- **Annahmen:** Zeitraum, Busgröße und -takt, Abfahrtszeiten, Ermittler, Städte an/aus und je Betrugsart Anteil, Euro je Fall und Aufdeckungsquote.

## Bildschirmgrößen

Die App passt sich an: Auf dem Handy stehen Karte, Kennzahlen und Auswertung untereinander, ab 900 px Breite (oder quer gehaltenem Handy) stehen Karte und Seitenleiste nebeneinander und füllen den Bildschirm. Der Kartenausschnitt wird an die verfügbare Fläche angepasst, auf kleinen Bildschirmen werden die Symbole größer, auf großen Monitoren werden schärfere Kartenkacheln geladen. In schmalen Seitenleisten werden Spalten zusammengefasst.

## Technik

- `engine.js`: ereignisdiskrete Simulations-Engine aus Flowtomation, ergänzt um feste Abfahrten (`depart`) an Warteschlangen und eine feste erste Ankunft (`first`) an Eingängen.
- `model.js`: baut aus den Annahmen das Modell und zählt die Bewegungen der Personen (Fälle, Geld, Aufdeckung). Läuft im Browser und in Node.
- `index.html`: Oberfläche mit Karte (OpenStreetMap-Kacheln), läuft ohne Abhängigkeiten und offline als PWA (`sw.js`, `manifest.json`).
- Tests: `node --test tests/model.test.js` und `node tests/ui.test.js` (Playwright, Desktop und iPhone-Größe).
- Veröffentlichung: Bei jedem Push auf `main` kopiert `.github/workflows/pages.yml` die App in den Zweig `gh-pages`. Unter Settings → Pages diesen Zweig auswählen (bei privaten Repos nur mit GitHub Pro).
