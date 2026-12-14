# Werkregels voor deze repo

- Gewone HTML/CSS/JS-modules, geen build-stap, geen framework. Alles wat de browser laadt staat in de repo (`vendor/`), geen CDN's.
- Alle teksten op het scherm zijn Nederlands, eenvoudig, voor kinderen van de middelbare school.
- Antwoordcontrole (eigenaar, 2026-12-13): getypte antwoorden moeten 100% exact zijn, inclusief diacrieten. Alleen spaties, het soort apostrof/aanhalingsteken, Unicode-vorm en (per set instelbaar) hoofdletters worden vergeven. Goede antwoorden mogen gescheiden zijn met `;`, `,` of `/`, en tekst tussen haakjes is optioneel (eigenaar, 2026-12-14). Niet versoepelen zonder te vragen. Tests: `tests/answer.test.js`.
- Gebruikersinhoud altijd via `esc()` in HTML.
- Elke wijziging: `npm test` groen, en de browsertest `tests/e2e/smoke.mjs`. Wijzig je opslag of regels: ook `scripts/run-rules-tests.sh` en `scripts/run-firebase-e2e.sh`.
- Database: alleen onder `users/{uid}/sets` en `users/{uid}/progress`. Wijzigingen zijn toevoegend (nieuwe optionele velden); nooit bestaande data hernoemen of verwijderen zonder te vragen.
- Publiceren gaat alleen via de workflow na groene tests; de eigenaar merget naar `main`.
