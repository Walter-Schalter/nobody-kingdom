# Fortschritt
Neue Sitzung: erst diese Datei, dann `PLAN.md` und `docs/INTERFACES.md` lesen. Arbeitsregeln: nur der Lead committet, Subagenten immer Sonnet, höchstens 5, je eigene Dateien. Leon nie Geheimnis, Kombos oder Boss verraten (`docs/SPOILERS.md`).

## Stand: Testversion fertig, wartet auf Leons Feedback
Live: https://walter-schalter.github.io/nobody-kingdom/ (GitHub Pages aus dem Branch `claude/project-thread-mpgayu`, Ordner `/`). Jeder Push dorthin geht direkt online.

## Fertig
- Phase 1 bis 3: Gerüst, alle Module, zwei Sonnet-Tester, Korrekturen.
- Bot: 30 von 30 Durchläufen gewonnen (18 normal, 12 schwach mit Neuladen), 15 bis 22,5 Minuten. Danach nur Shiny und Void seltener gemacht: 9 von 9 gewonnen.
- Live-Link: je Skill ein ganzer Lauf in Chromium mit Neuladen, keine Konsolenfehler.

## Bekannte Schwächen
- Nicht auf echtem Handy geprüft (GPU-Leistung, iOS-Ton, Safe Areas), Sound nicht angehört, kein Mensch hat gespielt.
- Einzelne Läufe haben Lücken bis etwa 165 s ohne etwas wirklich Neues.
- Riftstep-Dauertippen im Kreis oder auf einem Windschacht kann den Boss nach mehreren Toden schlagen. Stillstehen nie.
- Leuchtfeuer gehen vor dem Boss selten aus, die Verteidigung ist also noch wenig wichtig.
- Neuladen setzt Erze und Abklingzeit von Stone Kin zurück.
- Hohe Kulisse kann Figuren dahinter teilweise verdecken.

## Nächster Schritt
Stopp. Auf Leons Feedback warten, dann priorisieren.

## Befehle
`npm start` (Server auf 8080), `npm test`, `tools/bots.sh --runs 3 --seed 1` (`--react 0.5 --sloppy 0.4` für schwache Spieler, `--reload`, `--shuffle`), `node tools/idle.mjs`, `node tools/shots.mjs`, `node tools/live.mjs <url> <skill>`
