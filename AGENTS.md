# AGENTS.md – Arbeitsanweisungen für Coding-Agenten

Diese Datei dokumentiert Architektur, Regeln, Konventionen und Qualitätstore für das Repository **KochPlaner (`dinner_and_shopping_planner`)**.

## 1. Verbindliche Pflege-Regel (Dokumentation)
- **Halte `README.md` und `AGENTS.md` bei jeder zukünftigen Änderung aktuell.**
- Immer wenn neue Features, Tabs, Services, Abhängigkeiten, Speicher-Schema-Versionen, NPM-Skripte oder Architektur-Entscheidungen hinzukommen oder sich ändern, müssen `README.md` und `AGENTS.md` im selben Commit mitaktualisiert werden.

---

## 2. Produkt- & Architektur-Invarianten
1. **100 % lokal im Client (kein Backend, keine externe Datenbank):**
   - Gesamter App-Zustand liegt im `localStorage` unter dem Schlüssel `smart_kochplaner_state_v1` (aktuelles Schema: `version: 2`, verwaltet in `src/services/storage.ts`).
   - Die App muss rein statisch über `npm run build` (`vite.config.ts` mit `base: './'`) z. B. auf GitHub Pages deploybar bleiben.
2. **Datenschutz & Speicherhygiene:**
   - **Niemals** große Prospekt-PDF-Rohdateien im `localStorage` speichern – nur kompakte, normalisierte `OfferItem`-JSON-Objekte.
   - Der persönliche Gemini API-Key bleibt ausschließlich lokal im `localStorage` und wird beim JSON-Backup standardmäßig gestrippt (`exportAppStateJson` mit `includeApiKey: false` als Default).
   - Bei leerem Gemini API-Key muss die gesamte App fehlerfrei im **Offline-/Demo-Modus** funktionieren.
3. **Zielgerät & Sprache:**
   - Alle sichtbaren UI-Texte, Prompts, Fehlermeldungen und Demo-Daten sind auf **Deutsch**.
   - Mobile-first Hochformat (~390–412 px Breite, Einhandbedienung, z. B. Samsung Galaxy S26 FE):
     - Interaktive Touch-Ziele mindestens **44×44 px**.
     - Kein horizontales Überlaufen (`overflow-x`), einzeilige Preise (`whitespace-nowrap`, `tabular-nums`).
     - Alle Modals/Bottom-Sheets **immer** über `src/components/PortalModal.tsx` rendern, damit sie direkt in `document.body` (`z-[70]`) oberhalb der festen `BottomNav` (`z-40`) liegen und nicht durch Stacking-Contexts verdeckt werden.
     - `ToastBanner` liegt oben unter dem sticky Header (`top-[68px]`), damit untere Haupt-Buttons nie blockiert werden.
4. **Performance & Code-Splitting:**
   - `@google/genai` und `pdf-lib` werden in `src/services/aiService.ts` ausschließlich per dynamischem `import()` nachgeladen, damit das initiale Mobile-Bundle schlank bleibt.

---

## 3. Codebase-Landkarte

| Bereich | Datei(en) | Verantwortung |
| :--- | :--- | :--- |
| Einstieg & State | `src/App.tsx`, `src/main.tsx` | Zentraler React-State, Theme (`system`/`light`/`dark`), Tab-Routing, SW-Registrierung |
| Typen & Konstanten | `src/types/index.ts`, `src/constants/markets.ts` | Domänenmodell (`AppState` v2), Märkte (`aldi_sued`, `lidl`, `kaufland`, `netto`), 7 Laufweg-Kategorien, Tags |
| Demo-Daten | `src/data/demoData.ts` | 18 Stammgerichte, 3 Varianten, 4 Entdeckungen, dynamisch gültige Wochenangebote, 2 Reste, 3 Radar-Artikel |
| Persistenz & Backup | `src/services/storage.ts` | `loadAppState`, `saveAppState`, Schema-Migration, `resetToDemoState`, `exportAppStateJson`, `importAppStateJson` |
| Planungs- & Scoring-Logik | `src/services/scoring.ts` | 7-Tage-Sperre, linear abklingender Malus (`-60` -> `-30` -> `0`), Scoring, Reste-/Packungs-Synergien, 3-Wege-Preisvergleich, unscharfes Radar-Matching (`findRadarMatchesForOffers`) |
| Google Gemini KI | `src/services/aiService.ts` | `testConnection`, multimodales PDF-Parsing mit Structured Output, `pdf-lib`-Chunking (> 15 MB, Limit 60 MB), Rezept-KI (`variation` / `discovery`) mit Lernprofil |
| Angebots-Normalisierung | `src/utils/offerNormalizer.ts` | Einheiten-Parsing (`kg`/`g`/`ml`/`L`/Stangen/Bund), kanonische Schlüssel, Kategorie-Mapping, Deduplizierung |
| WhatsApp & Gruppierung | `src/services/whatsappFormatter.ts` | WhatsApp-Markdown-Format, `navigator.share` + `wa.me`-Fallback, Clipboard, Markt-/Laufweg-Gruppierung |
| Benachrichtigungen & Hardware | `src/services/notifications.ts`, `src/hooks/useWakeLock.ts` | Lokale Web Notifications für Radar-Treffer, Screen Wake Lock API |
| UI-Komponenten | `src/components/**` | `Header`, `BottomNav`, `PortalModal`, `SettingsModal`, `ToastBanner`, `planner/*`, `shopping/*`, `recipes/*`, `radar/*`, `leftovers/*` |
| PWA-Assets | `public/manifest.json`, `public/sw.js`, `public/icon.svg`, `index.html` | Installierbarkeit, Caching, Viewport-Fit, Theme-Color |

---

## 4. Domänen-Regeln (bei Änderungen bewahren)
- **Rotationslogik (`getRotationStatus`):**
  - `0–7` Tage seit `lastCookedDate`: hart gesperrt (`status: 'locked'`).
  - Tag `8` bis `14`: linear von `-60 Pkt` auf `-30 Pkt` (5 Pkt/Tag).
  - Tag `15` bis `20`: linear von `-30 Pkt` auf `0 Pkt`; ab Tag `21`: `0 Pkt` (`status: 'ready'`).
- **Supermarkt-Rollen:**
  - Primär für Essensplan & 3-Wege-Preisvergleich: `aldi_sued`, `lidl`.
  - Sekundär für Schnäppchen-Radar & Markenartikel: `kaufland`, `netto` (alle 4 Märkte werden vom Radar geprüft).
- **Gemini-Modelle:**
  - Standardmodell ist `gemini-2.5-flash` (konfigurierbar in `GEMINI_MODEL_OPTIONS`).
  - Bei Änderungen am `AppSettings`- oder `AppState`-Schema immer Rückwärtskompatibilität in `hydrateState` (`src/services/storage.ts`) sicherstellen.

---

## 5. Standard-Workflow & Qualitätsprüfung

Vor jedem Commit müssen alle folgenden Prüfungen fehlerfrei durchlaufen:

```bash
npm test         # Vitest Unit-Tests (aktuell 14 Tests in src/services/__tests__/)
npm run lint     # Oxlint (0 Warnungen, 0 Fehler)
npm run build    # tsc -b && vite build (prüft Typen & Bundle-Splitting)
```

Zusätzlich bei UI-Änderungen:
- Im mobilen Hochformat (~400×860 px) sowohl im Light- als auch im Dark-Mode auf Überläufe, Kontrast, Modal-Überlagerung und Konsolenfehler prüfen.
- Bestehende Unit-Tests erweitern, wenn sich Scoring, Normalisierung, Radar-Matching, Storage/Backup oder WhatsApp-Export ändern.
- `README.md` und `AGENTS.md` bei jeder relevanten Änderung synchron halten.
