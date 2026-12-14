# BlokBuddy

Een eigen studiesite in de stijl van Quizlet: sets met woordjes of begrippen, en drie manieren om te oefenen.

- **Kaarten**: omdraaien, vorige/volgende, schudden, kiezen welke kant eerst. Sorteren in *Ken ik* en *Nog lastig*; lastige kaarten (★) kun je apart oefenen.
- **Leren**: rondes van 7 kaarten. Eerst meerkeuze, daarna zelf typen. Wat fout gaat komt terug tot het goed is.
- **Toets**: zelf typen, meerkeuze en waar/niet waar door elkaar, met een cijfer (1 tot 10) en een lijst van wat fout ging.
- **Antwoordcontrole**: een getypt antwoord is alleen goed als het precies klopt, met accenten (é, è, ç, œ...). Bij alleen een accentfout zegt de site "Let op de accenten" en wijst de letter aan. Hoofdletters tellen niet mee, behalve als je dat per set aanzet (standaard aan bij Duits). Meer goede antwoorden: scheid ze met `;`, `,` of `/` (`mooi, knap`). Wat tussen haakjes staat mag je typen, maar hoeft niet (`l'échange (m)`).
- **Accenten typen**: knoppen met é è ê à ç œ ... boven het toetsenbord (ook op de telefoon), ⇧ voor een hoofdletter.
- **Set van een foto**: maak een foto van de woordenlijst in het boek. De site leest woord en vertaling (in de browser, met de open-source tekstherkenning Tesseract; de foto verlaat het apparaat niet). Daarna controleer je de lijst en vink je aan wat erin moet.
- **Tekst plakken**: `le chien - de hond`, `=`, `:` of tab als scheiding.
- **Voorlezen** met de stem van de browser.
- **Eigen omgeving per kind**: inloggen met naam en wachtwoord; elk kind ziet alleen de eigen sets (afgedwongen door de databaseregels, niet alleen door de site).

Werkt op laptop en telefoon (mobile first). Zolang Firebase niet is ingesteld draait de site in **demo-modus**: geen wachtwoord, alles blijft op dat apparaat.

## Firebase instellen (eenmalig, ongeveer 15 minuten)

1. Ga naar <https://console.firebase.google.com> en kies **Project toevoegen**. Naam bijvoorbeeld `blokbuddy`. Google Analytics mag uit.
2. **Inloggen aanzetten**: Build → *Authentication* → *Aan de slag* → *E-mail/wachtwoord* → aanzetten → Opslaan.
   - Tab *Settings* → *User actions*: vink **Enable create (sign-up)** uit. Dan kan niemand anders zelf een account maken.
3. **Accounts maken**: tab *Users* → *Add user*. Per kind:
   - E-mail: `<naam>@blokbuddy.invalid` (bijvoorbeeld `anna@blokbuddy.invalid`). De kinderen loggen dan in met alleen hun naam.
   - Wachtwoord: minstens 6 tekens.
   - Wachtwoord vergeten? Hier kun je het opnieuw instellen (de site stuurt geen mails).
4. **Database maken**: Build → *Firestore Database* → *Create database* → locatie **europe-west4 (Nederland)** of **eur3 (Europa)** → *production mode*.
   - Tab *Rules*: vervang alles door de inhoud van [`firestore.rules`](firestore.rules) → **Publish**.
5. **Site koppelen**: tandwiel → *Project settings* → *Your apps* → het `</>`-icoon (web) → naam `site` → *Register app*. Kopieer de waarden van `firebaseConfig` naar [`js/firebase-config.js`](js/firebase-config.js) (op GitHub: open het bestand, potloodje, plakken, *Commit changes*). Deze waarden zijn niet geheim.
6. **Domein toestaan**: Authentication → *Settings* → *Authorized domains* → *Add domain* → `mveen.github.io`.

Klaar: na de commit zet GitHub de site vanzelf opnieuw online (zie *Actions*), binnen een paar minuten.

Kosten: het gratis Spark-plan van Firebase is ruim genoeg (foto's worden niet opgeslagen, alleen de woordenlijsten).

## Hoe de site online komt

Elke wijziging op `main` gaat door de workflow *Testen en publiceren* (`.github/workflows/ci.yml`): eerst alle tests, pas als die groen zijn wordt de site gepubliceerd op GitHub Pages. Rood = de oude versie blijft staan.

Eenmalig in de repo: *Settings* → *Pages* → *Source*: **GitHub Actions**.

## Bestanden

| Bestand | Wat |
|---|---|
| `index.html`, `css/app.css` | De pagina en de hele opmaak (licht en donker) |
| `js/app.js` | Opstarten en navigatie (`#/set/<id>/leren` enz.) |
| `js/ui-*.js` | De schermen: inloggen, mijn sets, set, bewerken (met foto/tekst importeren), kaarten, leren, toets |
| `js/answer.js` | De antwoordcontrole (exact, met accenten) |
| `js/learn-engine.js`, `js/test-engine.js` | De logica van Leren en Toets (cijfer = 1 + 9 × deel goed) |
| `js/parse-pairs.js`, `js/ocr.js` | Tekst en foto omzetten naar woordparen |
| `js/sets.js`, `js/accents.js`, `js/login-name.js` | Sets en voortgang, accentletters per taal, inlognaam |
| `js/store-local.js`, `js/store-firebase.js` | Opslag: demo (in de browser) of Firebase |
| `js/firebase-config.js` | De Firebase-instellingen van jouw project |
| `firestore.rules` | De databaseregels: ieder alleen bij de eigen gegevens |
| `vendor/` | Firebase SDK 13.3.0, Tesseract.js 7.0.0 en taaldata (Frans, Engels, Duits, Spaans, Nederlands), door de site zelf geserveerd: geen CDN's van derden |
| `tests/` | Unit tests (`npm test`), browsertests (`tests/e2e/`), regeltests (`tests/rules/`) |
| `scripts/` | Lokale webserver en de emulator-testscripts |

## Zelf proberen of testen

- Site lokaal: `node scripts/serve.mjs` en open <http://localhost:8080/> (demo-modus).
- Unit tests: `npm test`.
- Browsertest: `PLAYWRIGHT_MODULE=<pad naar playwright/index.mjs> node tests/e2e/smoke.mjs`.
- Regels en inloggen tegen de Firebase-emulator (Java 21 nodig): `bash scripts/run-rules-tests.sh` en `bash scripts/run-firebase-e2e.sh`.

## Licenties

Eigen code: zie de repo. Tesseract.js en tesseract.js-core: Apache-2.0. Firebase JS SDK: Apache-2.0. Taaldata: tessdata (Apache-2.0).
