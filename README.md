# KochPlaner – Smarte Essensplanung & Einkaufsliste (PWA)

Mobile-first Web-App (PWA-fähig) auf Deutsch für flexible Essensplanung, Angebots-Optimierung (**Aldi Süd**, **Lidl**, **Kaufland**, **Netto**), Resteverwertung, Schnäppchen-Radar, Google Gemini Prospekt- & Rezept-KI sowie WhatsApp-Einkaufslisten – **100 % lokal im Browser** ohne eigenes Backend und ohne externe Datenbank.

## Überblick & Zielgerät

- **Mobile-first Design:** Optimiert für Einhandbedienung im Android-Hochformat (~390–412 px CSS-Breite, z. B. Samsung Galaxy S26 FE), feste 5-Tab Bottom-Navigation (*Planer*, *Einkauf*, *Rezepte*, *Radar*, *Reste*), mindestens 44×44 px Touch-Ziele, Light- & Dark-Mode.
- **PWA-fähig:** `public/manifest.json` („Zum Startbildschirm hinzufügen“), `public/icon.svg` und Offline-Service-Worker (`public/sw.js`).
- **Datenschutz & Lokalität:** Alle Stammgerichte, Bewertungen, Koch-Historie, extrahierten Angebote, Reste, Radar-Artikel, Einkaufslisten und der optionale Gemini API-Key werden ausschließlich lokal im `localStorage` gespeichert. Rohe Prospekt-PDFs werden niemals im `localStorage` abgelegt.

---

## Funktionsumfang

### 1. Flexibler 4-Schritte-Planer (Tab *Planer*)
1. **Prospekt-Status & PDF-Import:** Status-Karten für **Aldi Süd**, **Lidl** (primär) sowie **Kaufland**, **Netto** (sekundär/Radar). Multimodaler PDF-Prospekt-Import über `@google/genai` mit Structured Output (extrahiert nur Lebensmittel & Haushaltsartikel, ignoriert Non-Food), clientseitige Seitenaufteilung via `pdf-lib` für PDFs > 15 MB, Fortschrittsanzeige sowie kompakte Import-Vorschau mit Schnell-Löschen pro Eintrag.
2. **Planung konfigurieren:** Mobile-freundliche **14-Tage-Kalender-Auswahl** mit tippbaren Tages-Chips (beliebige Einzeltage auch mit Lücken sowie Schnell-Buttons **„Nächste 4 Tage“** / **„Ab morgen“**), Feld **„Einkaufstag“** (Standard: heute bzw. automatisch der Vortag des ersten künftigen Kochtags), Live-Anzeige der am Einkaufstag gültigen Prospektwochen (bzw. Warnhinweis mit Direkt-Button **„Prospekt hochladen“**), Personen in 0,5er-Schritten (z. B. 2,5 oder 3), Vegetarisch-Schalter (standardmäßig aktiv) und optionale Tag-Filter (z. B. `Max. 20 Min`, `One-Pot`, `Ofen`).
3. **Vorschläge prüfen, tauschen & bewerten:** Tageskarten mit konkretem Wochentag & Datum (z. B. **`Mi, 30.12.`**), Kosten, Angebots-Ersparnis, Angebots- & Reste-Badges, transparenter Score-Aufschlüsselung, **Bestätigen**, **Neu** (Einzeltag-Tausch), **Daumen hoch / runter** (lokales Lernprofil) sowie Gemini KI-Ideen (**„Ähnliche Variante“** & **„Neu zum Entdecken“**) inkl. 1-Tap **„Zu Stammgerichten speichern“**.
4. **Supermarkt-Preisvergleich:** Vergleich zwischen **Nur Aldi Süd**, **Nur Lidl** und **Kombiniert (Aldi Süd + Lidl)** auf Basis exakt am gewählten Einkaufstag gültiger Angebote (`validFrom <= Einkaufstag <= validTo`) inkl. deutlicher Ersparnis-Differenz, automatischem Reste-Abzug, Vormerken neuer Packungsreste und optionaler Übernahme aktueller Radar-Schnäppchen.

### 2. Deterministische Planungs- & Reste-Logik
- **7-Tage-Sperre + abklingender Malus (exakt zum Kochtag):** Gerichte mit `lastCookedDate` 0–7 Tage vor dem jeweiligen geplanten Kochdatum sind hart gesperrt; von Tag 8 (`-60 Pkt`) über Tag 14 (`-30 Pkt`) bis Tag 21 (`0 Pkt`) klingt der Rotations-Malus linear ab. Beim Bestätigen eines Plans werden `lastCookedDate` und Historie exakt auf die geplanten Kalendertage gesetzt.
- **Exakter Datums-Abgleich:** Angebote fließen bei Plan-Erstellung, Einzeltag-Tausch und Supermarkt-Preisvergleich nur ein, wenn `validFrom <= Einkaufstag <= validTo`.
- **Scoring:** `Basiswert + Angebots-Bonus + Reste-Bonus + Präferenz-Score + Packungs-Synergie - Rotations-Malus`.
- **Packungsgrößen & Reste (Tab *Reste*):** Angebrochene Packungen werden zuerst innerhalb derselben Planung verwertet; verbleibende Reste werden automatisch im Tab *Reste* vorgemerkt und bei der nächsten Planung priorisiert und abgezogen.

### 3. Einkaufsliste & WhatsApp-Export (Tab *Einkauf*)
- Übernimmt den geplanten **Einkaufstag** und die **konkreten Kochtage** sichtbar im Kopfbereich.
- Gruppiert nach Supermarkt und sortiert nach anpassbarem **Laufweg** (`Obst & Gemüse`, `Backwaren`, `Kühlregal & Milchprodukte`, `Veggie-Alternativen / Fleisch`, `Trockensortiment & Konserven`, `Tiefkühl`, `Getränke & Sonstiges`).
- Große Checkboxen (erledigte Artikel wandern eingeklappt nach unten), Quick-Add für manuelle Artikel, **„Bildschirm wach halten“** (Screen Wake Lock API).
- **WhatsApp-Export:** Prominente Buttons **„Über WhatsApp teilen“** (`navigator.share` / `wa.me`-Fallback) und **„Für WhatsApp kopieren“** mit datierter Überschrift (z. B. `🛒 *Einkaufsliste für Mo, 04.01.* (Kochen: Di 05.01., Mi 06.01., Fr 08.01.)`), Live-Vorschau und Option „Auch abgehakte einschließen“.

### 4. Rezepte, Schnäppchen-Radar & Lokales Backup
- **Rezepte (Tab *Rezepte*):** Suche, Tag-Filter, vollständiges CRUD, Rotations-Status (*Bereit*, *Malus aktiv*, *Gesperrt noch X Tage*) und Daumen-Bewertungen.
- **Schnäppchen-Radar (Tab *Radar*):** Vorratsartikel mit Zielzeitraum, optionalem Zielpreis und bevorzugten Märkten. Unmittelbarer unscharfer Abgleich nach jedem PDF-Import, prominentes rotes Treffer-Banner mit 1-Tap **„Auf Einkaufsliste“**, rotes Tab-Badge und optionale lokale Browser-Benachrichtigungen (Web Notifications API).
- **Einstellungen & Backup:** Persönlicher Gemini API-Key + **dynamische Modellabfrage** (**„Verfügbare Modelle laden“** über `v1beta/models`, automatisch mit **„Verbindung testen“** ausgeführt, gefiltert auf `generateContent`-Modelle ohne Spezialmodelle, mit `gemini-*-flash` & `latest`-Aliasen oben, zweizeiliger Anzeige aus `displayName` + Modell-ID sowie lokalem Cache im `localStorage` und 404-Direktlink zum Neu-Laden), Laufweg-Reihenfolge, Darstellung (System/Hell/Dunkel), Entdeckungs-Anteil, **„Daten sichern (JSON-Export)“**, **„Backup wiederherstellen (JSON-Import)“** und **„Demo-Daten zurücksetzen“**.

---

## Tech-Stack & Browser-Kompatibilität

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4 (`@tailwindcss/vite`), `lucide-react`
- **KI & PDF (lazy-loaded):** `@google/genai`, `pdf-lib`
- **Qualitätssicherung:** Vitest (Unit-Tests), Oxlint, TypeScript (`tsc -b`)
- **Browser-Kompatibilität:** Optimiert für **Chrome**, **Brave**, **Kiwi Browser**, **Firefox**, **Safari** und **Edge** durch explizite ES2020/CSS-Build-Targets (`chrome95`, `safari15`, `firefox102`), `100vh`/`100dvh`-Fallbacks und standardkonforme Web-APIs.

---

## Projektstruktur

```text
public/
  icon.svg                        # Skalierbares PWA-App-Icon
  manifest.json                   # Web App Manifest (Android Home Screen)
  sw.js                           # Offline-Service-Worker
src/
  App.tsx                         # Zentraler Zustand, Theme, Tabs & Handler
  main.tsx                        # Einstiegspunkt + Production Service Worker
  index.css                       # Tailwind v4 Design-Tokens & Mobile-Utilities
  constants/markets.ts            # Märkte, Laufweg-Kategorien & Rezept-Tags
  data/demoData.ts                # 18 Stammgerichte, Varianten, Entdeckungen, Demo-Angebote, Reste & Radar
  hooks/useWakeLock.ts            # Screen Wake Lock API Hook
  types/index.ts                  # Zentrale TypeScript-Domänentypen
  utils/
    dateAndFormat.ts              # Datums-, Euro-, Mengen- & Key-Formatierung
    offerNormalizer.ts            # Normalisierung & Deduplizierung extrahierter Prospekt-Angebote
  services/
    aiService.ts                  # Google Gemini API (dynamische Modellliste, PDF-Parsing, Rezept-KI, Verbindungstest, 404-Erkennung) + Offline-Fallback
    notifications.ts              # Web Notifications API für Radar-Treffer
    scoring.ts                    # Rotation, Scoring, Planer, Preisvergleich & unscharfes Radar-Matching
    storage.ts                    # localStorage-Persistenz, Schema-Migration (v4) & JSON-Backup
    whatsappFormatter.ts          # WhatsApp-Export, Share-API, Clipboard & Markt/Laufweg-Gruppierung
    __tests__/                    # Vitest Unit-Tests (aiService, storage, scoring, offerNormalizer, whatsappFormatter)
  components/
    Header.tsx                    # Kompakter Sticky-Header mit Theme- & Settings-Buttons
    BottomNav.tsx                 # Feste 5-Tab Bottom-Navigation mit Live-Badges
    PortalModal.tsx               # React-Portal-Modal oberhalb der Bottom-Navigation
    SettingsModal.tsx             # Dynamische Gemini-Modellauswahl, Benachrichtigungen, Laufweg, Backup & Demo-Reset
    ToastBanner.tsx               # Status-Benachrichtigungen unterhalb des Headers (inkl. optionaler Aktions-Buttons)
    planner/                      # PlannerTab, PlannerStepper, Step1Flyers..Step4Comparison
    shopping/ShoppingTab.tsx      # Einkaufsliste, WhatsApp-Export, Quick-Add & Wake Lock
    recipes/RecipesTab.tsx        # Rezeptverwaltung (CRUD, Filter, Rotation)
    radar/RadarTab.tsx            # Schnäppchen-Radar & Angebots-Treffer
    leftovers/LeftoversTab.tsx    # Offene Reste & schnelle Mengen-Anpassung
```

---

## Entwicklung, Tests & Deployment

```bash
npm install      # Abhängigkeiten installieren
npm run dev      # Lokaler Entwicklungsserver (http://localhost:5173)
npm test         # Vitest Unit-Tests ausführen
npm run lint     # Oxlint Prüfung ausführen
npm run build    # TypeScript-Prüfung + statischer Production-Build in dist/
npm run preview  # Gebauten Production-Stand lokal prüfen
```

### Google Gemini API einrichten (optional)
1. Kostenlosen bzw. persönlichen API-Key in [Google AI Studio](https://aistudio.google.com/apikey) erstellen.
2. In der App oben rechts auf **Einstellungen** tippen, den Key im Bereich **Google Gemini API** eintragen und **„Verfügbare Modelle laden“** oder direkt **„Verbindung testen“** drücken.
3. Ein passendes schnelles Flash- oder `latest`-Modell aus der geladenen Liste auswählen (wird lokal im `localStorage` gespeichert; falls ein Modell später nicht mehr existiert (404), führt ein Hinweis direkt zurück in die Einstellungen zum Neu-Laden).
4. Ohne API-Key bleibt die App vollständig nutzbar im lokalen **Demo-/Offline-Modus**.

### GitHub Pages Deployment
`vite.config.ts` nutzt `base: './'`, sodass der gesamte Inhalt von `dist/` nach `npm run build` ohne Pfadanpassung direkt über GitHub Pages oder jeden statischen Webhost ausgeliefert werden kann.

---

## Dokumentation aktuell halten

Für KI-Agenten und Mitwirkende gelten die Projekt-Konventionen in [`AGENTS.md`](./AGENTS.md). Bei jeder funktionalen oder strukturellen Änderung werden `README.md` und `AGENTS.md` gemeinsam aktualisiert.
