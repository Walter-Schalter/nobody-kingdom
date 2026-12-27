# Nobody's Kingdom – Plan der Testversion

**Eine Frage:** Macht der Kern Spaß? Der Kern ist: bewegen, ausweichen, automatisch zuschlagen, Beute einsammeln, neues Land kaufen, und das neue Land ändert, wie man kämpft.
Diese Datei ist spoilerfrei. Kombos, Geheimnis und Boss stehen in `docs/SPOILERS.md`.

## Aufbau
- Statische Web-App ohne Build-Schritt: ES-Module, Three.js liegt in `vendor/`. GitHub Pages kann den Ordner direkt ausliefern.
- `src/sim/` ist reine Spiellogik ohne Grafik, 60 feste Schritte pro Sekunde, mit Startwert reproduzierbar. Dadurch spielt der Testbot einen ganzen Durchlauf in Node in Sekunden.
- `src/view/` zeichnet und vertont, `src/ui/` ist Oberfläche und Speicherstand, `src/input.js` die Steuerung. Sie lesen den Zustand und reagieren auf Ereignisse.
- Schnittstellen, Zustand, Ereignisse, Dateibesitz: `docs/INTERFACES.md`. Alle Zahlen: `src/sim/balance.js`.

## Ablauf eines Durchlaufs (Ziel etwa 20 Minuten)
| Zeit | Was |
|---|---|
| 0:00 | Winzige Insel, Dunkelheit, nach wenigen Sekunden erster Gegner |
| unter 1:00 | Erstes Land (Quarry), Mining beginnt |
| etwa 1:30 | Skill-Wahl: drei Steine am Feuer, jederzeit wechselbar |
| 2 bis 15 min | Alle 1,5 bis 2 Minuten ein Landstück, dazwischen neue Gegner, Elite, Überfälle, Shiny und Void |
| etwa 15 min | Letztes Land löst das Finale aus: drei Angriffswellen auf das Land |
| danach | Boss, 60 bis 120 Sekunden, dann Ende |

## Landstücke (10 kaufbar, 8 nötig fürs Finale)
Quarry: Erze. Briarwood: Dornen halten Gegner, Beeren heilen. Gale Field: Windschächte schleudern dich über das Land. Frostmere: Eis, du rutschst, Gegner frieren. Sporecap Hollow: explodierende Pilze. Ember Forge: Feuer erhitzt die Klinge. Storm Spire: Blitze folgen dir. Old Barrow: Gefallene kämpfen für dich. Moonwell: Vollmond, mehr Gegner und mehr Beute. Empty Throne: Finale.

## Skills (einer ausgerüstet, Tap irgendwo löst ihn aus)
- **Riftstep** (Bewegung): Sprung durch Gegner, zwei Ladungen, Risse verletzen, was sie berührt.
- **Stone Kin** (Stellungsspiel): Steinfigur lockt Gegner an, zweiter Tap sprengt sie.
- **Harvest Moon** (Risiko): keine Abklingzeit, lädt durch Treffer und knappes Ausweichen, Klingen kreisen.
Shiny und Void verändern jeweils die Wirkung des ausgerüsteten Skills.

## Lesbarkeit
Warnfarbe `PAL.WARN` (Pinkrot) nur für Gegnerangriffe. Jeder Schaden am Helden wird vorher angezeigt.

## Phasen
1. Gerüst und Schnittstellen (Lead). 2. Fünf Sonnet-Agenten, je eigene Dateien. 3. Neue Sonnet-Tester, Korrekturen über den Lead.

## Entscheidungen
- Land wird bezahlt, indem man auf dem Feld am Rand steht. Kein Menü.
- Zwei Rohstoffe: Embers (Gegner) und Ore (Mining). Preise steigen nach Anzahl, nicht nach Landstück, damit die Reihenfolge frei ist.
- Land hat ein Leuchtfeuer. Angreifer können es löschen, dann ruht die Wirkung, bis man es wieder entzündet.
- Tod kostet 15 % der Embers und führt zurück zum Feuer. Kein Game Over.
- Dev-Parameter stehen oben in `src/main.js`.
