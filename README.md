# KochPlaner – Smarte Essensplanung & Einkaufsliste (PWA)

Mobile-first Web-App (PWA-fähig) auf Deutsch für smarte Essensplanung, Angebots-Optimierung (Aldi Süd, Lidl, Kaufland, Netto), Resteverwertung, Schnäppchen-Radar, Google Gemini Prospekt- & Rezept-KI sowie WhatsApp-Einkaufslisten – **komplett lokal im Browser** ohne eigenes Backend oder externe Datenbank.

## Features
- **Mobile-first & PWA:** Optimiert für Einhandbedienung im Android-Hochformat (z. B. Samsung Galaxy S26 FE, 390–412 px Breite), feste 5-Tab Bottom-Navigation mit rotem Radar-Badge, Light- & Dark-Mode, `manifest.json` + Offline Service Worker.
- **Lokale Google Gemini API Integration (`src/services/aiService.ts`):**
  - Persönlicher Gemini API-Key ausschließlich lokal im `localStorage`, Modellwahl (Standard: `gemini-2.5-flash`) und **„Verbindung testen“** in den Einstellungen.
  - Ohne API-Key arbeitet die App nahtlos im Demo-/Offline-Modus weiter.
- **Multimodaler PDF-Prospekt-Import (`@google/genai` + `pdf-lib`):**
  - Extrahiert per Structured Output gezielt Lebensmittel- & Haushaltsangebote (ignoriert Non-Food) und speichert niemals Roh-PDFs im `localStorage`.
  - Automatische clientseitige Seitenaufteilung via `pdf-lib` für große PDFs (> 15 MB), Fortschrittsanzeige und kompakte Import-Vorschau mit Löschfunktion pro Eintrag.
- **Schnäppchen-Radar & Benachrichtigungen:**
  - Sofortiger unscharfer Angebots-Abgleich nach jedem PDF-Import, prominentes Treffer-Banner mit 1-Tap „Auf Einkaufsliste“, rotes Radar-Tab-Badge und optionale lokale Browser-Benachrichtigungen (Web Notifications API).
- **4-Schritte-Planer + Gemini Rezept-Vorschläge:**
  - Deterministische Planungslogik (`src/services/scoring.ts`): 7-Tage-Sperre, linear abklingender Malus, Packungsgrößen- & Reste-Tracking, Supermarkt-Preisvergleich (**Nur Aldi Süd**, **Nur Lidl**, **Kombiniert**).
  - KI-generierte **„Ähnliche Varianten“** und **„Neu zum Entdecken“** passend zu Angeboten, offenen Resten und Daumen-Lernprofil inkl. 1-Tap **„Zu Stammgerichten speichern“**.
- **Einkaufsliste & WhatsApp-Export (`src/services/whatsappFormatter.ts`):** Gruppiert nach Markt & anpassbarem Laufweg, Quick-Add, Screen Wake Lock API, Teilen über WhatsApp & Copy-to-Clipboard.
- **Lokales JSON-Backup:** „Daten sichern (JSON-Export)“ & „Backup wiederherstellen (JSON-Import)“ in den Einstellungen.

## Entwicklung & Build

```bash
npm install
npm run dev      # Lokaler Dev-Server
npm test         # Vitest Unit-Tests
npm run lint     # Oxlint Prüfung
npm run build    # Statischer Production-Build in dist/ (GitHub Pages kompatibel)
```
