# BlokBuddy

Een eigen studiesite in de stijl van Quizlet: sets met woordjes of begrippen, en verschillende manieren om te oefenen. De keuzes volgen het leeronderzoek: zelf ophalen uit je hoofd en herhalen verspreid over dagen werken het best.

Op het startscherm (**Mijn sets**) staan je sets, met **Nieuwe set** en **Set van een foto**. Per set zijn er deze manieren om te oefenen: **Kaarten**, **Leren**, **Typen**, **Luisteren**, **Herhalen** en **Toets**.

- **Kaarten**: omdraaien, ◀ ▶ voor vorige/volgende, **Schudden**, en met de knop **Voorkant** kies je welke taal voorop staat. Sorteren met **Ken ik** en **Nog lastig**; lastige kaarten (★) oefen je apart met **Alleen lastige**.
- **Leren**: rondes van 7 kaarten. Eerst meerkeuze (kies uit vier), daarna zelf typen. Wat fout gaat komt terug tot het goed is. Bij **Richting** kies je welke kant je antwoordt, of **Door elkaar**. De schakelaar *Meerkeuze andersom* staat standaard aan: bij meerkeuze herken je dan eerst het woord in de vreemde taal, daarna schrijf je het zelf (niet bij Door elkaar). Na een fout typ je het goede antwoord eerst over (schakelaar *Na een fout het goede antwoord overtypen*). Een **Hint** toont de eerste letter van elk woord, en bij elke klik een letter meer; met een hint telt een kaart nog niet als bekend. Meerkeuze goed = **Deels**, zelf goed getypt = **Bekend**. Heel lange antwoorden (meer dan 60 tekens) typ je niet: je klikt **Toon antwoord** en zegt zelf **Ik wist het** of **Ik wist het niet**.
- **Typen** en **Luisteren**: alleen zelf typen; bij Luisteren zegt de stem het woord en typ je wat je hoort. Luisteren staat er alleen als de browser kan voorlezen.
- **Herhalen**: een woord dat je al kende komt terug net voordat je het zou vergeten. De planning is FSRS, het open-source rekenmodel dat ook Anki gebruikt (`vendor/ts-fsrs`, MIT): goed in één keer = langer wachten, goed met een hint = iets korter, fout = morgen weer. Altijd zelf typen, geen meerkeuze. Op het startscherm staat **Vandaag herhalen: … woorden** met één knop **Alles herhalen** voor alle sets; op de setpagina staat **Herhaal … woorden van vandaag**.
- **Toetsdatum** per set (mag leeg), in te vullen op de setpagina of bij Bewerken: tot de toets komen woorden vaker terug (wachten is hoogstens 40% van de dagen die over zijn, de laatste keer de dag ervoor). Het startscherm toont de toetsen van de komende 14 dagen en wat er nog te leren of te herhalen is.
- **Ezelsbruggetje** per kaart (mag leeg): zelf te bedenken bij Bewerken, of meteen na een fout met **Bedenk een ezelsbruggetje**. Je ziet het na een fout, bij een hint, op de achterkant van de kaart en in de lijst op de setpagina. Het mag het antwoord niet verklappen: gelijk aan het woord of de vertaling, of maar 1 of 2 letters verschil, wordt geweigerd (accenten, hoofdletters en spaties tellen daarbij niet). Een ouder ezelsbruggetje dat dat wel doet, blijft bewaard maar wordt bij het oefenen niet getoond.
- **Toets**: kies het **Aantal vragen**, de **Soort vragen** (*Zelf typen*, *Meerkeuze*, *Waar of niet waar*, *Koppelen*) en de richting, dan **Start de toets**. Alle vragen staan onder elkaar, elk in een eigen vak met een nummer ("3 van 10"); onderaan **Inleveren**. De uitslag geeft een cijfer (1 tot 10), een ring met het percentage, goed en fout, de tijd en alle vragen (met de schakelaar **Alleen de foute**). Foute woorden krijgen een ★; met **Oefen de … foute** maak je een nieuwe toets met alleen die woorden.
- **Licht of donker**: knop in de bovenbalk (*Licht maken* / *Donker maken*); de keuze blijft bewaard op dat apparaat. Zonder keuze volgt de site de instelling van het apparaat.
- **Oefenscherm zonder afleiding**: tijdens het oefenen verdwijnt de bovenbalk; linksboven wissel je van manier, rechtsboven ✕ (terug naar de set). Fout is oranje, goed groen, met afwisselende complimenten. Geluidjes kun je aanzetten.
- **Setpagina**: voortgang in woorden ("12 van 30 bekend") en een knop **Begin met leren**, **Verder leren** of **Nog een keer leren**. Met **Vertalingen verbergen** kun je jezelf overhoren en per woord de vertaling aantikken. Met ☆ markeer je een woord als lastig.
- **Antwoordcontrole**: een getypt antwoord is alleen goed als het precies klopt, met accenten (é, è, ç, œ...). Bij alleen een accentfout zegt de site "Bijna! Let op de accenten." en markeert de letters die anders zijn. Hoofdletters tellen niet mee, behalve als je bij Bewerken *Hoofdletters: Moeten kloppen* kiest (standaard bij Duits). Meer goede antwoorden: scheid ze met `;`, `,` of `/` (`mooi, knap`). Wat tussen haakjes staat mag je typen, maar hoeft niet (`l'échange (m)`).
- **Accenten typen**: knoppen met é è ê à ç œ ... boven het toetsenbord (ook op de telefoon), ⇧ voor een hoofdletter.
- **Set van een foto** (knop op het startscherm, of **Foto** bij Bewerken): maak of kies een of meer foto's van de woordenlijst in het boek, of plak een afbeelding (Ctrl+V). Een foto kun je draaien of weghalen. Met **Woorden lezen** leest de site woord en vertaling (in de browser, met de open-source tekstherkenning Tesseract; de foto verlaat het apparaat niet). Daarna controleer je de lijst, vink je aan wat erin moet, markeer je met ☆ wat je lastig vindt en klik je **Aangevinkte toevoegen**.
- **Tekst plakken** (knop bij Bewerken): een woord per regel, bijvoorbeeld `le chien - de hond`; ook `=`, `:` of tab als scheiding. Zonder scheidingsteken: om en om een regel woord en een regel vertaling.
- **Voorlezen** met de stem van de browser. De site kiest het liefst een stem die op het apparaat zelf staat (geen online stem). Op het scherm **Stemmen** (link "Bekijk de stemmen" onderaan het startscherm; op de telefoon ook in het menu achter je letter rechtsboven) zie je per taal welke stem de site gebruikt, kun je bij *Andere stem* een andere kiezen en met **Probeer** luisteren. Die keuze geldt alleen op dat apparaat. Let op: Firefox op de Mac spreekt vreemde talen vaak met een verkeerde stem uit; dat is een fout in Firefox. Gebruik daar Safari om te laten voorlezen.
- **Eigen omgeving per kind**: inloggen met naam en wachtwoord; elk kind ziet alleen de eigen sets (afgedwongen door de databaseregels, niet alleen door de site).

Werkt op laptop en telefoon (mobile first), in Chrome, Safari en Firefox. In de bovenbalk staat de versie: datum en tijd van publiceren en de commit (bijvoorbeeld `15-12 22:05 · c184848`).

De site is gekoppeld aan het Firebase-project `blokbuddy` (zie [`js/firebase-config.js`](js/firebase-config.js)). Staat daar `apiKey: 'VUL-IN'`, dan draait de site in **demo-modus**: geen wachtwoord, alles blijft in de browser van dat apparaat. De browsertest gebruikt die demo-modus.

## Firebase instellen (al gedaan; alleen nodig voor een nieuw project)

De namen hieronder zijn die van de Engelse Firebase-console (december 2026). Google past de console soms aan; zoek dan op de naam van de stap.

1. Ga naar <https://console.firebase.google.com> en maak een nieuw project. Google Analytics mag uit.
2. **Inloggen aanzetten**: *Security* → *Authentication* → tab *Sign-in method* → *Email/password* aanzetten → *Save*.
   - Tab *Settings* → *User actions*: zet het zelf aanmaken van accounts (*Enable create (sign-up)*) uit. Dan kan niemand anders zelf een account maken.
3. **Accounts maken**: tab *Users* → *Add user*. Per kind:
   - E-mail: `<naam>@blokbuddy.invalid`. De kinderen loggen dan in met alleen hun naam (een volledig e-mailadres mag ook).
   - Wachtwoord: minstens 6 tekens.
   - Wachtwoord vergeten? Hier kun je het opnieuw instellen (de site stuurt geen mails).
4. **Database maken**: *Databases & Storage* → *Firestore* → *Create database* → locatie **europe-west4 (Nederland)** → *Production mode* → *Create*.
   - Tab *Rules*: vervang alles door de inhoud van [`firestore.rules`](firestore.rules) → *Publish*.
5. **Site koppelen**: tandwiel → *Project settings* → *Your apps* → het `</>`-icoon (web) → een naam → *Register app*. Kopieer de waarden van `firebaseConfig` naar [`js/firebase-config.js`](js/firebase-config.js) (op GitHub: open het bestand, potloodje, plakken, *Commit changes*). Deze waarden zijn niet geheim.
6. **Domein toestaan**: *Authentication* → tab *Settings* → *Authorized domains* → *Add domain* → `mveen.github.io`.

Klaar: na de commit zet GitHub de site vanzelf opnieuw online (zie *Actions*), binnen een paar minuten.

Kosten: het gratis Spark-plan van Firebase is ruim genoeg (foto's worden niet opgeslagen, alleen de woordenlijsten).

## Hoe de site online komt

Elke wijziging op `main` gaat door de workflow *Testen en publiceren* (`.github/workflows/ci.yml`): eerst alle tests (unit tests, databaseregels en inloggen tegen de Firebase-emulator, en de browsertest in Chromium, WebKit/Safari en Firefox), pas als die groen zijn wordt de site gepubliceerd op GitHub Pages. Rood = de oude versie blijft staan. De jobs heten `firebase`, `browser (chromium)`, `browser (webkit)`, `browser (firefox)` en `deploy`.

Mislukt alleen `deploy`? Druk dan niet op *Re-run jobs*: in dezelfde run komt dan een tweede pakketje `github-pages` bij en dat geeft altijd een fout. Start in plaats daarvan een nieuwe run: *Actions* → *Testen en publiceren* → *Run workflow* → branch `main`.

Eenmalig in de repo: *Settings* → *Pages* → *Source*: **GitHub Actions**.

## Bestanden

| Bestand | Wat |
|---|---|
| `index.html`, `css/app.css` | De pagina en de hele opmaak (licht en donker) |
| `js/app.js` | Opstarten, navigatie (`#/set/<id>/leren`, `/typen`, `/luisteren`, `/herhalen`, `/toets`, `#/herhalen` voor Alles herhalen, `#/stemmen` enz.) en de licht/donker-knop |
| `js/ui-*.js` | De schermen: inloggen (`ui-login`), Mijn sets (`ui-home`), set (`ui-set`), bewerken met foto/tekst (`ui-edit`), kaarten (`ui-cards`), leren/typen/luisteren/herhalen (`ui-learn`), toets (`ui-test`), stemmen (`ui-voices`) |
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
| `tests/` | Unit tests (`tests/*.test.js`, `npm test`), browsertests (`tests/e2e/smoke.mjs` in demo-modus, `tests/e2e/firebase.mjs` tegen de emulator), regeltests (`tests/rules/`) |
| `scripts/` | Lokale webserver en de emulator-testscripts |

## Zelf proberen of testen

- Site lokaal: `node scripts/serve.mjs` en open <http://localhost:8080/>. Let op: dit gebruikt het echte Firebase-project. Voor de demo-modus zet je in `js/firebase-config.js` tijdelijk `apiKey: 'VUL-IN'` (niet committen).
- Unit tests: `npm test`.
- Browsertest: `PLAYWRIGHT_MODULE=<pad naar playwright/index.mjs> node tests/e2e/smoke.mjs` (één browser: zet `ONLY=chromium`, `webkit` of `firefox` ervoor).
- Regels en inloggen tegen de Firebase-emulator (Java 21 nodig): `bash scripts/run-rules-tests.sh` en `bash scripts/run-firebase-e2e.sh`.

## Licenties

Eigen code: er is (nog) geen licentiebestand. Tesseract.js en tesseract.js-core: Apache-2.0. Firebase JS SDK: Apache-2.0. ts-fsrs: MIT. Taaldata: tessdata (Apache-2.0).
