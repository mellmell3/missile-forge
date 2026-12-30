# Missile Forge

Browser-Spiel: Raketen aus Teilen bauen, Schiffe versenken, sich von 1944 bis heute hochforschen. Vite, TypeScript, three.js. Kein Framework, kein Server, nichts wird geladen: Modelle, Bilder und Klänge entstehen im Code.

## Regeln

- Mit dem Auftraggeber Deutsch (Schweiz, «ss»), kurz. Das Spiel selbst ganz auf Englisch, Sprache der US Navy, wenig Text.
- Aussehen: Kalter Krieg, wenige Farben, Papier und Stahl. Computer zuerst, das Handy zählt vorerst nicht.
- Technik passt zur Zeit, aber keine echten geschichtlichen Ereignisse. Spielwerte erfunden, nichts Nukleares. Echte Flugzeug- und Schiffstypen sind erlaubt. Keine fremden Bilder, Töne oder Schriften.
- Nur bauen, was verlangt ist. Grössere Umbauten der Oberfläche zuerst als Bild zeigen.
- Das Repo ist öffentlich: keine Namen, Pfade, Schlüssel. Hochladen und Releases nur auf ausdrückliche Ansage, nie mit Force-Push.
- README: nur die Tabelle Datum, Uhrzeit, Stand, Bild. Ideen und Fahrplan stehen in IDEEN.md.

## Spielen und Spielstände

`npm run dev`, dann http://localhost:5183 (nur localhost, nie ins Netz). `/?test` = alles offen, `/?career` = frischer Anfang 1944, beide mit eigenem Fach (`src/core/slots.ts`).

Der Spielstand auf localhost:5183 gehört dem Auftraggeber: nie darin testen, nie löschen. Geprüft wird im eigenen, leeren, stummen Chrome. Format Version 1 muss immer laden; neue Felder in `src/core/save.ts` brauchen einen Vorgabewert.

## Aufbau

| Ordner | Inhalt |
| --- | --- |
| `src/core` | Regeln und Rechnung ohne Browser und ohne three: Teile, Bauplan, Flug, Schaden, Wachen, Forschung, Aufstieg, Spielstand. Dazu gehören die Kerntests in `tests/` |
| `src/game` | Ablauf mit Bild: `battle.ts` (Angriff), `launch.ts` (Raketenstart), `homing.ts` (Landung), Kameras, Nachbearbeitung |
| `src/models` | 3D-Modelle: `missiles.ts`, `rockets.ts`, `ship-*.ts`, `jet-*.ts`, `base*.ts`, Werkstatt `workshop.ts` |
| `src/world` | Himmel, Meer, Licht, Effekte, Weltraum |
| `src/ui` | Oberfläche aus DOM mit `h()` aus `dom.ts`: `panel.ts` und `builder.ts` (Werkbank), `hud.ts` (Flug), `central.ts` (CIC), `ready.ts`, `chart.ts`, `research.ts` |
| `src/cic` | Der Raum der Zentrale: Radar, Tafeln, Papiere, Waffenpult |
| `src/sound` | Klänge, gerechnet in einem Worker |
| `src/main.ts` | verbindet alles |

Fast jede Datei beginnt mit einer Zeile, was sie tut. Masse intern in Metern und Sekunden, Anzeige über `core/units.ts`. Aufstieg und Missionen: `core/campaign.ts`. Erster Tag (Führer, welche Werkzeuge die Werkbank schon zeigt): `core/first-day.ts`. CSS ist global: vor einer neuen Klasse mit `grep` prüfen, ob es sie schon gibt.

## Arbeiten

Nicht im Hauptordner, dort läuft das Spiel des Auftraggebers. Eigene Arbeitskopie mit `git worktree add`, `node_modules` als Verknüpfung (nie committen, nie `git add -A`).

1. `sh tools/bauen`: Testbau nach `.shots/test` (mit `window.game`), nach jeder Änderung an `src`
2. `TEIL=finger tools/ohne tools/check.mjs`: eine Browserprüfung, ohne Server und Port. Welche Teile es gibt, steht in `tools/runde.sh`
3. `sh tools/unit.sh`: alle Kerntests, wenige Sekunden
4. `tools/uebernehmen "English text"`: Typen prüfen, committen, Fast-Forward nach main, Blick auf localhost. Neue Dateien vorher einzeln mit `git add`. `TRAILER` = Zeile am Ende des Commits

Ganze Runde nur vor einem neuen Stand (rund 15 Minuten, im Hintergrund): `for g in 9 5 4 3 1 2 6 7 8 u; do sh tools/runde.sh $g; done`. Grün heisst: jede Zeile endet mit `: 0 …`. «Zeit um» unter Last: den Teil einzeln wiederholen. Während eine Runde läuft, nicht neu bauen (sonst `sh tools/bauen .shots/test2` und `ORDNER=.shots/test2`).

Echter Bau: `npx vite build`, dann `TEIL=finger node tools/check-build.mjs` und `TEIL=tasten …`.

Ein Testlauf im unsichtbaren Chrome muss unter 25 Sekunden bleiben, danach beendet er sich. Immer `--mute-audio`.

Im Testbau startet das Spiel an der Werkbank. `?base&test` und `?base&career` starten auf der Basis.

## Bilder

`tools/ohne tools/bilder/<name>.mjs …` schreibt nach `.shots/z/` (nicht im Repo). Nützlich: `rund.mjs bench line cic orders chart` (alle Räume), `neu.mjs a|b|c` (erster Start), `wache.mjs career` (erste Wache), `echt.mjs flug|schiff|basis` (volle Auflösung), `landziel.mjs`, `rampe.mjs`. Mehrere Bilder auf einem Blatt: `node tools/sheet.mjs aus.png 2 1000 a.png b.png`.

Neuer Stand: Bild mit `tools/stand.mjs`, dann `tools/stand 2.41`, dann `tools/uebernehmen "Stand 2.41: …"`.
