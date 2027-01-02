# Familien-Tablet

Familien-Organizer für das Tablet im Flur (Lenovo Idea Tab mit Fully Kiosk) und die iPhones der Familie.
Eine einzige Datei `index.html`, gehostet über GitHub Pages: https://stefanxroemer-bit.github.io/Familienorganizer/

**Bereiche:** Übersicht (Wand), Kind, Aufgaben, Einkaufen, Kochen (Römers Küche), Ausflug (Aktivitäten für einen beliebigen Tag)
Direkt öffnen mit `#wand`, `#kind`, `#todos`, `#einkaufen`, `#kochen` oder `#ausflug` am Ende der Adresse (z. B. für NFC-Chips).
Neue Aufgabe per Link (Siri-Kurzbefehl): `https://stefanxroemer-bit.github.io/Familienorganizer/?todo=Text&wer=stefan` (`wer` = `stefan`, `kiara` oder `beide`).
Zum Ausprobieren ohne Konto: `#demo`.

## Aufbau

| Baustein | Dienst |
| --- | --- |
| App | `index.html` (ohne Build-Schritt), Bibliotheken und Schrift in `lib/`, Offline-Start über `sw.js` |
| Hosting | GitHub Pages (Branch `main`, Ordner `/`) |
| Datenbank, Login | Supabase, Region Frankfurt, ein Familienkonto, Row Level Security |
| Kalender | iCloud „Familie" und „Kind" (öffentlich). Link in der App einfügen, Abruf über Datenbank-Funktionen aus `supabase/kalender.sql` |
| Wetter | Open-Meteo, Standard Düsseldorf |
| Ausflug | Konkrete Termine für 14 Tage aus Stadt-Kultur-Familie, Kindaling und Musenkuss. Eine GitHub Action (`.github/workflows/ausflug.yml`, `ausflug/sammeln.ts`) sammelt sie nachts in den Zweig `daten`. Dazu Links, sortiert nach Wetter |
| Kochen | Römers Küche (ab v5.0) schickt ausgewählte Zutaten auf die Einkaufsliste. Ab v6.3 zeigt sie auf dem Handy dieselbe Liste (Tabelle `shopping_items`): Einstellungen → „Code für Römers Küche kopieren", in Römers Küche unter Einkauf einfügen und anmelden |
| Einkauf | Kacheln mit Bild: Tabelle `ARTIKEL` ordnet Namen ein Bild zu (Bögen 18 bis 21 in `BOEGEN`), `KATALOG` liefert Vorschläge, `mitMenge` macht aus „2 Milch" „Milch (2)" |
| Gänge | Block `GAENGE` bis `gangVon` steht wortgleich in Römers Küche. Änderungen immer in beiden Apps |

**Listen werden nicht abgeglichen (Meldung 42501 oder PGRST205):** `supabase/abgleich.sql` einmal ausführen. Seit Herbst 2026 gibt Supabase neue Tabellen nicht mehr von selbst für Apps frei. Die App behält Einträge solange auf dem Gerät und lädt sie danach hoch.

## Keine Geheimnisse im Code

- Supabase-Adresse und Publishable Key werden **pro Gerät** eingegeben, nicht im Repo gespeichert.
- Kalender-Links werden in der App eingefügt und liegen **nur** in der Tabelle `kalender_links`. Sie ist für Geräte nicht lesbar, die App bekommt nur die Termine.

## Einrichtung

1. **iCloud:** Kalender „Familie" und „Kind" anlegen, mit der Familie **teilen** (Schreibrechte) und zusätzlich „Öffentlicher Kalender" einschalten.
2. **Supabase:** Projekt anlegen (Frankfurt), im SQL Editor `supabase/schema.sql` und danach `supabase/todos.sql` und `supabase/kalender.sql` ausführen, unter Authentication das Familienkonto anlegen und „Allow new users to sign up" ausschalten.
3. **Ausflug:** nichts zu tun. Bleiben die Termine stehen: GitHub, Reiter „Actions", „Ausflug-Termine sammeln", dort „Enable workflow" bzw. „Run workflow" (GitHub schaltet Zeitpläne nach 60 Tagen ohne Änderungen ab).
4. **Öffnen:** Seite am iPhone öffnen, Supabase-Adresse und Publishable Key eingeben (Project Settings → API Keys), einloggen, über Safari „Zum Home-Bildschirm".
5. **Kalender verbinden:** in der App Einstellungen → Kalender → „Verbinden", öffentlichen Link einfügen. Gilt danach auf allen Geräten.
6. **Weitere Geräte:** auf dem eingerichteten Gerät Einstellungen → „Weiteres Gerät verbinden" zeigt einen QR-Code mit Adresse, öffentlichem Schlüssel und E-Mail (ohne Passwort). Auf dem neuen Gerät „QR-Code scannen", Passwort eingeben, fertig. iPhone und iPad: die App zuerst zum Home-Bildschirm hinzufügen und dort scannen, sie hat einen eigenen Speicher.
   Passwort vergessen: an einem angemeldeten Handy Einstellungen → „Passwort ändern". Andere Geräte danach neu anmelden.
7. **Tablet:** Fully Kiosk, Seite als Startseite, Bewegungserkennung, Start beim Hochfahren, Kiosk-Sperre mit PIN.

**Umstieg von v1.x:** `supabase/kalender.sql` einmal ausführen und beide Links in der App einfügen. Danach können die Edge Function `kalender` und die Secrets `ICAL_FAMILIE` / `ICAL_KIND` gelöscht werden. Bis dahin nutzt die App sie weiter.

## Tipps für Kalendertitel

| Schreibweise | Wirkung |
| --- | --- |
| `🎾 Tennis` | Emoji am Anfang wird als Symbol genommen (Kind- und Familienkalender) |
| `S Zahnarzt` · `K Yoga` · `SK Elternabend` (großes S/K, Doppelpunkt optional) | Farbiger Kreis S, K oder 👥 am Symbol im Familienkalender |
| Termin auf der Wand antippen | Details mit Titel, Zeit und Ort |
| Aufgabe mit Emoji beginnen (`🎾 Schläger bespannen`) | Eigenes Symbol in den Todos |

**Bedienung:** Plus in der Übersicht trägt Aufgabe oder Einkauf ein. Aufgabe antippen = Datum, Person und Wiederholung ändern, nach links wischen = löschen. Abhaken, Anlegen und Löschen lassen sich rückgängig machen. Am Handy stehen Kochen, Ausflug und Einstellungen unter „Mehr". Neu laden: Einstellungen → „App aktualisieren".

## Gemalte Symbole

Emojis bleiben der Schlüssel, die App zeigt dazu ein gemaltes Bild aus `bilder/symbole-01.webp` bis `-17.webp` (je 4 x 3 Motive). Emojis ohne Bild erscheinen wie gewohnt.
Neuer Bogen: Bild (1024 x 768, weißer Grund) mit `python3 bilder/symbole.py bilder bogen18.jpg` freistellen, in `index.html` eine Zeile in `BOEGEN` ergänzen und in `sw.js` die Anzahl und den Namen `CACHE` hochzählen.

## Update

Geänderte Dateien im Repo ersetzen → nach ca. 1 Minute live. Ändern sich Dateien in `lib/`, in `sw.js` den Namen `familie-v3` hochzählen. Geräte laden nachts um 3 Uhr neu.

## Tests

`node tests/app.test.mjs` prüft Anlegen, Abhaken, Rückgängig, Abgleich (nachgebauter Server), Direktlinks, Kontrast und Tippflächen in drei Größen, `node tests/offline.test.mjs` den Offline-Start und den Umstieg von der alten Version. Beide brauchen Playwright (`npm i playwright`), alle Daten darin sind erfunden.
