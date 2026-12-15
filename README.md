# BlokBuddy

Een eigen studiesite in de stijl van Quizlet: sets met woordjes of begrippen, en verschillende manieren om te oefenen. De keuzes volgen het leeronderzoek: zelf ophalen uit je hoofd en herhalen verspreid over dagen werken het best.

- **Kaarten**: omdraaien, vorige/volgende, schudden, kiezen welke kant eerst. Sorteren in *Ken ik* en *Nog lastig*; lastige kaarten (★) kun je apart oefenen.
- **Leren**: rondes van 7 kaarten. Eerst meerkeuze (standaard andersom: eerst het Franse woord herkennen), daarna zelf typen. Wat fout gaat komt terug tot het goed is. Na een fout typ je het goede antwoord eerst over (uit te zetten). Een **hint** toont de eerste letters; met een hint telt een kaart nog niet als bekend. Meerkeuze goed = **deels**, zelf goed getypt = **bekend**.
- **Typen** en **Luisteren**: alleen zelf typen; bij Luisteren zegt de stem het woord en typ je wat je hoort.
- **Herhalen**: een bekend woord komt terug net voordat je het zou vergeten. De planning is FSRS, het open-source rekenmodel dat ook Anki gebruikt (`vendor/ts-fsrs`, MIT): goed in één keer = langer wachten, goed met een hint = iets korter, fout = morgen weer. Altijd zelf typen, geen meerkeuze. Op het startscherm staat hoeveel er vandaag te herhalen is, met één knop **Alles herhalen** voor alle sets.
- **Toetsdatum** per set (mag leeg): tot de toets komen woorden vaker terug (wachten is hoogstens 40% van de dagen die over zijn, de laatste keer de dag ervoor). Het startscherm toont welke toetsen eraan komen en wat er nog te leren is.
- **Ezelsbruggetje** per kaart (mag leeg): zelf te bedenken in Bewerken, of meteen na een fout. Je ziet het na een fout, bij een hint, op de achterkant van de kaart en in de lijst. Het mag het antwoord niet verklappen: gelijk aan het woord of de vertaling, of maar 1 of 2 letters verschil, wordt geweigerd (accenten, hoofdletters en spaties tellen daarbij niet).
- **Toets**: zelf typen, meerkeuze, waar/niet waar en koppelen door elkaar, elke vraag op een eigen kaart ("3 van 10"), met een cijfer (1 tot 10), een ring met het percentage, de tijd en een lijst van wat fout ging.
- **Licht of donker**: knop in de bovenbalk; de keuze blijft bewaard op dat apparaat. Zonder keuze volgt de site de instelling van het apparaat.
- **Oefenscherm zonder afleiding**: tijdens het oefenen verdwijnt de bovenbalk; linksboven wissel je van manier, rechtsboven ✕. Fout is oranje, goed groen, met afwisselende complimenten. Geluidjes kun je aanzetten.
- **Setpagina**: voortgang in woorden en een knop "Verder leren"; vertalingen kun je verbergen en per woord aantikken.
- **Antwoordcontrole**: een getypt antwoord is alleen goed als het precies klopt, met accenten (é, è, ç, œ...). Bij alleen een accentfout zegt de site "Let op de accenten" en wijst de letter aan. Hoofdletters tellen niet mee, behalve als je dat per set aanzet (standaard aan bij Duits). Meer goede antwoorden: scheid ze met `;`, `,` of `/` (`mooi, knap`). Wat tussen haakjes staat mag je typen, maar hoeft niet (`l'échange (m)`).
- **Accenten typen**: knoppen met é è ê à ç œ ... boven het toetsenbord (ook op de telefoon), ⇧ voor een hoofdletter.
- **Set van een foto**: maak een foto van de woordenlijst in het boek. De site leest woord en vertaling (in de browser, met de open-source tekstherkenning Tesseract; de foto verlaat het apparaat niet). Daarna controleer je de lijst, vink je aan wat erin moet en markeer je met ☆ wat je lastig vindt.
- **Tekst plakken**: `le chien - de hond`, `=`, `:` of tab als scheiding.
- **Voorlezen** met een stem die op het apparaat zelf staat (geen online stem). Op het scherm **Stemmen** (link onderaan het startscherm; op de telefoon ook in het menu rechtsboven) zie je per taal welke stem de site gebruikt, kun je een andere kiezen en die proberen. Die keuze geldt alleen op dat apparaat. Let op: Firefox op de Mac spreekt vreemde talen vaak met een verkeerde stem uit; dat is een fout in Firefox. Gebruik daar Safari om te laten voorlezen.
- **Eigen omgeving per kind**: inloggen met naam en wachtwoord; elk kind ziet alleen de eigen sets (afgedwongen door de databaseregels, niet alleen door de site).

Werkt op laptop en telefoon (mobile first), in Chrome, Safari en Firefox. In de bovenbalk staat de versie (datum en tijd van publiceren · commit). Zolang Firebase niet is ingesteld draait de site in **demo-modus**: geen wachtwoord, alles blijft op dat apparaat.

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

Elke wijziging op `main` gaat door de workflow *Testen en publiceren* (`.github/workflows/ci.yml`): eerst alle tests (unit tests, databaseregels en inloggen tegen de Firebase-emulator, en de browsertest in Chromium, WebKit/Safari en Firefox), pas als die groen zijn wordt de site gepubliceerd op GitHub Pages. Rood = de oude versie blijft staan.

Eenmalig in de repo: *Settings* → *Pages* → *Source*: **GitHub Actions**.

## Bestanden

| Bestand | Wat |
|---|---|
| `index.html`, `css/app.css` | De pagina en de hele opmaak (licht en donker) |
| `js/app.js` | Opstarten, navigatie (`#/set/<id>/leren`, `#/herhalen`, `#/stemmen` enz.) en de licht/donker-knop |
| `js/ui-*.js` | De schermen: inloggen, startscherm, set, bewerken (met foto/tekst importeren), kaarten, leren/typen/luisteren/herhalen, toets, stemmen |
| `js/ui-common.js`, `js/icons.js` | Gedeelde stukjes (o.a. `esc()`, voorlezen) en de iconen |
| `js/answer.js` | De antwoordcontrole (exact, met accenten; alternatieven en haakjes) |
| `js/learn-engine.js`, `js/test-engine.js` | De logica van Leren en Toets (cijfer = 1 + 9 × deel goed) |
| `js/review.js` | Herhalen: planning met FSRS, rekening houdend met de toetsdatum |
| `js/memo.js` | Regels voor het ezelsbruggetje (mag het antwoord niet verklappen) |
| `js/version.js` | De versie in de bovenbalk (ingevuld door de workflow) |
| `js/parse-pairs.js`, `js/ocr.js` | Tekst en foto omzetten naar woordparen |
| `js/sets.js`, `js/accents.js`, `js/login-name.js` | Sets en voortgang, accentletters per taal, inlognaam |
| `js/store-local.js`, `js/store-firebase.js` | Opslag: demo (in de browser) of Firebase |
| `js/firebase-config.js` | De Firebase-instellingen van jouw project |
| `firestore.rules` | De databaseregels: ieder alleen bij de eigen gegevens (`users/{uid}/sets` en `users/{uid}/progress`) |
| `vendor/` | Firebase SDK 13.3.0, Tesseract.js 7.0.0, ts-fsrs 5.4.1 en taaldata (Frans, Engels, Duits, Spaans, Nederlands), door de site zelf geserveerd: geen CDN's van derden |
| `tests/` | Unit tests (`npm test`), browsertests (`tests/e2e/`), regeltests (`tests/rules/`) |
| `scripts/` | Lokale webserver en de emulator-testscripts |

## Zelf proberen of testen

- Site lokaal: `node scripts/serve.mjs` en open <http://localhost:8080/> (demo-modus).
- Unit tests: `npm test`.
- Browsertest: `PLAYWRIGHT_MODULE=<pad naar playwright/index.mjs> node tests/e2e/smoke.mjs` (één browser: zet `ONLY=chromium`, `webkit` of `firefox` ervoor).
- Regels en inloggen tegen de Firebase-emulator (Java 21 nodig): `bash scripts/run-rules-tests.sh` en `bash scripts/run-firebase-e2e.sh`.

## Licenties

Eigen code: zie de repo. Tesseract.js en tesseract.js-core: Apache-2.0. Firebase JS SDK: Apache-2.0. ts-fsrs: MIT. Taaldata: tessdata (Apache-2.0).
