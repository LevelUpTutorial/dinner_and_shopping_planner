# AGENTS.md – Arbeitsanweisungen für Coding-Agenten

Diese Datei dokumentiert Architektur, Regeln, Konventionen und Qualitätstore für das Repository **KochPlaner (`dinner_and_shopping_planner`)**.

## 1. Verbindliche Pflege-Regel (Dokumentation)
- **Halte `README.md` und `AGENTS.md` bei jeder zukünftigen Änderung aktuell.**
- Immer wenn neue Features, Tabs, Services, Abhängigkeiten, Speicher-Schema-Versionen, NPM-Skripte oder Architektur-Entscheidungen hinzukommen oder sich ändern, müssen `README.md` und `AGENTS.md` im selben Commit mitaktualisiert werden.

---

## 2. Produkt- & Architektur-Invarianten
1. **100 % lokal im Client (kein Backend, keine externe Datenbank):**
   - Gesamter App-Zustand liegt im `localStorage` unter dem Schlüssel `smart_kochplaner_state_v1` (aktuelles Schema: `version: 4`, verwaltet in `src/services/storage.ts`).
   - Die App muss rein statisch über `npm run build` (`vite.config.ts` mit `base: './'`) z. B. auf GitHub Pages deploybar bleiben.
2. **Datenschutz & Speicherhygiene:**
   - **Niemals** große Prospekt-PDF-Rohdateien im `localStorage` speichern – nur kompakte, normalisierte `OfferItem`-JSON-Objekte.
   - Der persönliche Gemini API-Key bleibt ausschließlich lokal im `localStorage` und wird beim JSON-Backup standardmäßig gestrippt (`exportAppStateJson` mit `includeApiKey: false` als Default).
   - Bei leerem Gemini API-Key muss die gesamte App fehlerfrei im **Offline-/Demo-Modus** funktionieren.
3. **Zielgerät, Browser-Kompatibilität & Sprache:**
   - Alle sichtbaren UI-Texte, Prompts, Fehlermeldungen und Demo-Daten sind auf **Deutsch**.
   - Breite Browser-Kompatibilität (u. a. Chrome, Brave, Kiwi Browser, Firefox, Safari) über explizite Vite JS-/CSS-Build-Targets (`es2020`, `chrome95`, `safari15`, `firefox102`), `100vh`/`100dvh`-Fallbacks, standardkonformes `fetch` + `AbortController` sowie defensive Browser-API-Checks.
   - Mobile-first Hochformat (~390–412 px Breite, Einhandbedienung, z. B. Samsung Galaxy S26 FE):
     - Interaktive Touch-Ziele mindestens **44×44 px**.
     - Kein horizontales Überlaufen (`overflow-x`), einzeilige Preise (`whitespace-nowrap`, `tabular-nums`).
     - Alle Modals/Bottom-Sheets **immer** über `src/components/PortalModal.tsx` rendern, damit sie direkt in `document.body` (`z-[70]`) oberhalb der festen `BottomNav` (`z-40`) liegen und nicht durch Stacking-Contexts verdeckt werden.
     - `ToastBanner` liegt oben unter dem sticky Header (`top-[68px]`), damit untere Haupt-Buttons nie blockiert werden, und unterstützt optionale Aktions-Buttons (z. B. 404-Direktlink in die Einstellungen).
4. **Performance & Code-Splitting:**
   - `@google/genai` und `pdf-lib` werden in `src/services/aiService.ts` ausschließlich per dynamischem `import()` nachgeladen, damit das initiale Mobile-Bundle schlank bleibt.

---

## 3. Codebase-Landkarte

| Bereich | Datei(en) | Verantwortung |
| :--- | :--- | :--- |
| Einstieg & State | `src/App.tsx`, `src/main.tsx` | Zentraler React-State, Theme (`system`/`light`/`dark`), Tab-Routing, SW-Registrierung |
| Typen & Konstanten | `src/types/index.ts`, `src/constants/markets.ts` | Domänenmodell (`AppState` v4 inkl. `PlannerConfig.cookingDates`/`shoppingDate`, `PlannedDay.date`, `ShoppingListState` Datumsfelder, `GeminiModelOption`), Märkte (`aldi_sued`, `lidl`, `kaufland`, `netto`), 7 Laufweg-Kategorien, Tags |
| Demo-Daten | `src/data/demoData.ts` | 18 Stammgerichte, 3 Varianten, 4 Entdeckungen, dynamisch gültige Wochenangebote, 2 Reste, 3 Radar-Artikel |
| Persistenz & Backup | `src/services/storage.ts` | `loadAppState`, `saveAppState`, Schema-Migration (v1/v2/v3 -> v4 inkl. `availableGeminiModels` & Datumsfelder), `resetToDemoState`, `exportAppStateJson`, `importAppStateJson` |
| Planungs- & Scoring-Logik | `src/services/scoring.ts` | Exakter Datumsabgleich (`validFrom <= Einkaufstag <= validTo`), 7-Tage-Sperre & linear abklingender Malus (`-60` -> `-30` -> `0`) exakt zum geplanten Kochdatum, Scoring, Reste-/Packungs-Synergien, 3-Wege-Preisvergleich, unscharfes Radar-Matching (`findRadarMatchesForOffers`) |
| Google Gemini KI | `src/services/aiService.ts` | Dynamisches `fetchAvailableModels` (`v1beta/models`), Filterung (`generateContent`, ohne Spezialmodelle) & Flash/`latest`-Sortierung, `testConnection`, 404-Fehlererkennung (`GeminiApiError`, `isGeminiModelNotFoundError`), multimodales PDF-Parsing mit Structured Output, `pdf-lib`-Chunking (> 15 MB, Limit 60 MB), Rezept-KI (`variation` / `discovery`) mit Lernprofil |
| Angebots-Normalisierung | `src/utils/offerNormalizer.ts` | Einheiten-Parsing (`kg`/`g`/`ml`/`L`/Stangen/Bund), kanonische Schlüssel, Kategorie-Mapping, Deduplizierung |
| WhatsApp & Gruppierung | `src/services/whatsappFormatter.ts` | WhatsApp-Markdown-Format inkl. Einkaufs- & Kochdaten in der Überschrift, `navigator.share` + `wa.me`-Fallback, Clipboard, Markt-/Laufweg-Gruppierung |
| Benachrichtigungen & Hardware | `src/services/notifications.ts`, `src/hooks/useWakeLock.ts` | Lokale Web Notifications für Radar-Treffer, Screen Wake Lock API |
| UI-Komponenten | `src/components/**` | `Header`, `BottomNav`, `PortalModal`, `SettingsModal`, `ToastBanner`, `planner/*`, `shopping/*`, `recipes/*`, `radar/*`, `leftovers/*` |
| PWA-Assets | `public/manifest.json`, `public/sw.js`, `public/icon.svg`, `index.html` | Installierbarkeit, Caching, Viewport-Fit, Theme-Color |

---

## 4. Domänen-Regeln (bei Änderungen bewahren)
- **Rotationslogik (`getRotationStatus`) – exakt zum jeweiligen Kochtag:**
  - `0–7` Tage seit `lastCookedDate` bezogen auf das jeweilige geplante Kochdatum (`PlannedDay.date`): hart gesperrt (`status: 'locked'`).
  - Tag `8` bis `14`: linear von `-60 Pkt` auf `-30 Pkt` (5 Pkt/Tag).
  - Tag `15` bis `20`: linear von `-30 Pkt` auf `0 Pkt`; ab Tag `21`: `0 Pkt` (`status: 'ready'`).
  - Beim Bestätigen eines Plans (`handleFinalizeShoppingList`) werden `lastCookedDate` und `cookingHistory` exakt auf die bestätigten Kalendertage gesetzt.
- **Exakter Angebots-Datumsabgleich (`isOfferActiveOnDate` / `getActiveOffersByMarket`):**
  - Ein Angebot gilt beim Essensplan erstellen, beim Tauschen und im Preisvergleich nur dann als verfügbar, wenn `validFrom <= Einkaufstag <= validTo`.
- **Supermarkt-Rollen:**
  - Primär für Essensplan & 3-Wege-Preisvergleich: `aldi_sued`, `lidl`.
  - Sekundär für Schnäppchen-Radar & Markenartikel: `kaufland`, `netto` (alle 4 Märkte werden vom Radar geprüft).
- **Gemini-Modelle (dynamisch, ohne feste Modellliste):**
  - Verfügbare Modelle werden per `fetchAvailableModels(apiKey)` über `GET https://generativelanguage.googleapis.com/v1beta/models?key=<apiKey>` geladen, auf `supportedGenerationMethods.includes('generateContent')` gefiltert (ohne Spezialmodelle wie `tts`, `live`, `audio`, `image`, `imagen`, `embedding`, `veo`, `transcribe`) und mit `gemini-*-flash`- sowie `latest`-Aliasen nach oben sortiert.
  - Die geladene Liste (`availableGeminiModels`) und die gewählte Modell-ID (`geminiModel`, Fallback: `gemini-flash-latest`) liegen lokal im `localStorage`.
  - Bei 404-Fehlern (gespeichertes Modell nicht mehr vorhanden) zeigen Toast und Planer-Hinweis einen Direktlink in die Einstellungen zum Neu-Laden der Modellliste.
  - Bei Änderungen am `AppSettings`- oder `AppState`-Schema immer Rückwärtskompatibilität in `hydrateState` (`src/services/storage.ts`) sicherstellen.

---

## 5. Standard-Workflow & Qualitätsprüfung

Vor jedem Commit müssen alle folgenden Prüfungen fehlerfrei durchlaufen:

```bash
npm test         # Vitest Unit-Tests (aktuell 26 Tests in src/services/__tests__/)
npm run lint     # Oxlint (0 Warnungen, 0 Fehler)
npm run build    # tsc -b && vite build (prüft Typen & Bundle-Splitting)
```

Zusätzlich bei UI-Änderungen:
- Im mobilen Hochformat (~400×860 px) sowohl im Light- als auch im Dark-Mode auf Überläufe, Kontrast, Modal-Überlagerung und Konsolenfehler prüfen.
- Bestehende Unit-Tests erweitern, wenn sich Scoring, Normalisierung, Radar-Matching, Gemini-Modellabfrage, Storage/Backup oder WhatsApp-Export ändern.
- `README.md` und `AGENTS.md` bei jeder relevanten Änderung synchron halten.
