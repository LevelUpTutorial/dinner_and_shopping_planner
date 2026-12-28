import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Bell,
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Monitor,
  Moon,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Sun,
  Upload,
  X,
} from 'lucide-react'
import { useState, type ChangeEvent } from 'react'
import { PortalModal } from './PortalModal'
import { AISLE_CATEGORIES, DEFAULT_AISLE_ORDER } from '../constants/markets'
import {
  aiService,
  GEMINI_MODEL_OPTIONS,
  type ConnectionTestResult,
} from '../services/aiService'
import {
  getNotificationPermissionStatus,
  requestNotificationPermission,
  type NotificationPermissionStatus,
} from '../services/notifications'
import { exportAppStateJson } from '../services/storage'
import type {
  AisleCategoryId,
  AppSettings,
  AppState,
  GeminiModelId,
  ThemeMode,
} from '../types'

interface SettingsModalProps {
  open: boolean
  state: AppState
  onClose: () => void
  onUpdateSettings: (settings: AppSettings) => void
  onResetDemoData: () => void
  onImportJson: (jsonText: string) => void
  onToast: (text: string, tone?: 'success' | 'info' | 'warning') => void
}

export function SettingsModal({
  open,
  state,
  onClose,
  onUpdateSettings,
  onResetDemoData,
  onImportJson,
  onToast,
}: SettingsModalProps) {
  const [confirmReset, setConfirmReset] = useState(false)
  const [showApiKey, setShowApiKey] = useState(false)
  const [testingConnection, setTestingConnection] = useState(false)
  const [testResult, setTestResult] = useState<ConnectionTestResult | null>(null)
  const [includeApiKeyInBackup, setIncludeApiKeyInBackup] = useState(false)
  const [notifPermission, setNotifPermission] = useState<NotificationPermissionStatus>(() =>
    getNotificationPermissionStatus(),
  )

  if (!open) return null

  const { settings } = state
  const isGeminiConfigured = aiService.isGeminiConfigured({
    apiKey: settings.geminiApiKey,
    model: settings.geminiModel,
  })
  const selectedModelMeta =
    GEMINI_MODEL_OPTIONS.find((m) => m.id === settings.geminiModel) ?? GEMINI_MODEL_OPTIONS[0]

  const moveAisle = (index: number, direction: -1 | 1) => {
    const target = index + direction
    if (target < 0 || target >= settings.aisleOrder.length) return
    const next = [...settings.aisleOrder]
    const [moved] = next.splice(index, 1)
    next.splice(target, 0, moved)
    onUpdateSettings({ ...settings, aisleOrder: next })
  }

  const handleTestConnection = async () => {
    setTestingConnection(true)
    setTestResult(null)
    const result = await aiService.testConnection({
      apiKey: settings.geminiApiKey,
      model: settings.geminiModel,
    })
    setTestResult(result)
    setTestingConnection(false)
  }

  const handleToggleNotifications = async () => {
    if (settings.radarNotificationsEnabled) {
      onUpdateSettings({ ...settings, radarNotificationsEnabled: false })
      onToast('Browser-Benachrichtigungen für Radar-Treffer deaktiviert.', 'info')
      return
    }

    const perm = await requestNotificationPermission()
    setNotifPermission(perm)
    if (perm === 'granted') {
      onUpdateSettings({ ...settings, radarNotificationsEnabled: true })
      onToast('Browser-Benachrichtigungen für Radar-Treffer aktiviert!', 'success')
    } else if (perm === 'denied') {
      onUpdateSettings({ ...settings, radarNotificationsEnabled: false })
      onToast(
        'Benachrichtigungen sind im Browser blockiert. Bitte in den Website-Einstellungen erlauben.',
        'warning',
      )
    } else if (perm === 'unsupported') {
      onToast('Dieser Browser unterstützt keine lokalen Web-Benachrichtigungen.', 'warning')
    }
  }

  const handleExport = () => {
    const json = exportAppStateJson(state, { includeApiKey: includeApiKeyInBackup })
    const blob = new Blob([json], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `kochplaner-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
    onToast('Backup-Datei (.json) wurde heruntergeladen.', 'success')
  }

  const handleImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const text = await file.text()
      onImportJson(text)
    } catch {
      onToast('Backup-Datei konnte nicht gelesen werden.', 'warning')
    } finally {
      e.target.value = ''
    }
  }

  const themeOptions: { id: ThemeMode; label: string; icon: typeof Sun }[] = [
    { id: 'system', label: 'System', icon: Monitor },
    { id: 'light', label: 'Hell', icon: Sun },
    { id: 'dark', label: 'Dunkel', icon: Moon },
  ]

  return (
    <PortalModal open={open} onClose={onClose}>
      <div className="animate-slide-up flex max-h-[90vh] w-full max-w-md flex-col rounded-t-3xl bg-white pb-safe shadow-2xl sm:rounded-3xl dark:bg-[#1a1f1c]">
        <div className="flex items-center justify-between border-b border-stone-200 px-4 py-3.5 dark:border-stone-800">
          <div>
            <h2 className="text-base font-bold text-stone-900 dark:text-stone-100">
              Einstellungen
            </h2>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              100 % lokal gespeichert · kein externes Backend
            </p>
          </div>
          <button
            id="btn-close-settings"
            type="button"
            onClick={onClose}
            aria-label="Einstellungen schließen"
            className="flex h-11 w-11 items-center justify-center rounded-xl text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4">
          {/* ==================== 1. GOOGLE GEMINI KONFIGURATION ==================== */}
          <section className="space-y-3 rounded-2xl border border-stone-200/90 bg-stone-50/80 p-3.5 dark:border-stone-800 dark:bg-stone-900/50">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-stone-800 dark:text-stone-200">
                  Google Gemini API
                </h3>
              </div>
              <span
                id="gemini-status-badge"
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  isGeminiConfigured
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                    : 'bg-stone-200 text-stone-700 dark:bg-stone-800 dark:text-stone-300'
                }`}
              >
                {isGeminiConfigured ? 'Gemini aktiv' : 'Offline-/Demo-Modus'}
              </span>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label
                  htmlFor="input-gemini-api-key"
                  className="text-xs font-bold text-stone-700 dark:text-stone-300"
                >
                  Persönlicher API-Key
                </label>
                <a
                  href="https://aistudio.google.com/apikey"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 underline-offset-2 hover:underline dark:text-emerald-400"
                >
                  <span>Google AI Studio</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>

              <div className="flex gap-1.5">
                <div className="relative flex-1">
                  <KeyRound className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-stone-400" />
                  <input
                    id="input-gemini-api-key"
                    type={showApiKey ? 'text' : 'password'}
                    autoComplete="off"
                    spellCheck={false}
                    placeholder="AIza… (leer lassen für Demo-Modus)"
                    value={settings.geminiApiKey}
                    onChange={(e) => {
                      setTestResult(null)
                      onUpdateSettings({ ...settings, geminiApiKey: e.target.value })
                    }}
                    className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white pr-10 pl-9 text-xs font-mono text-stone-900 placeholder:font-sans placeholder:text-stone-400 focus:border-emerald-600 focus:outline-none dark:border-stone-700 dark:bg-stone-950 dark:text-stone-100"
                  />
                  <button
                    type="button"
                    onClick={() => setShowApiKey((v) => !v)}
                    aria-label={showApiKey ? 'API-Key verbergen' : 'API-Key anzeigen'}
                    className="absolute top-1/2 right-1 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-stone-400 hover:text-stone-700 dark:hover:text-stone-200"
                  >
                    {showApiKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>

                {settings.geminiApiKey && (
                  <button
                    type="button"
                    onClick={() => {
                      setTestResult(null)
                      onUpdateSettings({ ...settings, geminiApiKey: '' })
                      onToast('API-Key entfernt – Demo-/Offline-Modus aktiv.', 'info')
                    }}
                    aria-label="API-Key löschen"
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-stone-300 bg-white text-stone-500 hover:text-rose-600 dark:border-stone-700 dark:bg-stone-900"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              <p className="mt-1.5 flex items-start gap-1.5 text-[11px] leading-snug text-stone-500 dark:text-stone-400">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700 dark:text-emerald-400" />
                <span>
                  Wird ausschließlich lokal im <code>localStorage</code> deines Geräts gespeichert
                  und niemals an Drittserver übertragen.
                </span>
              </p>
            </div>

            {/* Modell-Auswahl */}
            <div>
              <label
                htmlFor="select-gemini-model"
                className="mb-1 block text-xs font-bold text-stone-700 dark:text-stone-300"
              >
                Gemini-Modell
              </label>
              <select
                id="select-gemini-model"
                value={settings.geminiModel}
                onChange={(e) => {
                  setTestResult(null)
                  onUpdateSettings({
                    ...settings,
                    geminiModel: e.target.value as GeminiModelId,
                  })
                }}
                className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3 text-xs font-semibold text-stone-900 focus:border-emerald-600 focus:outline-none dark:border-stone-700 dark:bg-stone-950 dark:text-stone-100"
              >
                {GEMINI_MODEL_OPTIONS.map((model) => (
                  <option key={model.id} value={model.id}>
                    {model.label}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-[11px] text-stone-500 dark:text-stone-400">
                {selectedModelMeta.hint}
              </p>
            </div>

            {/* Verbindung testen */}
            <button
              id="btn-test-gemini"
              type="button"
              disabled={testingConnection || !settings.geminiApiKey.trim()}
              onClick={() => void handleTestConnection()}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-3 text-xs font-bold text-white transition-all hover:bg-emerald-800 active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-stone-300 disabled:text-stone-500 dark:bg-emerald-600 dark:disabled:bg-stone-800 dark:disabled:text-stone-500"
            >
              {testingConnection ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Prüfe Verbindung…</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  <span>Verbindung testen</span>
                </>
              )}
            </button>

            {testResult && (
              <div
                className={`flex items-start gap-2 rounded-xl px-3 py-2 text-xs font-medium ${
                  testResult.ok
                    ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/70 dark:text-emerald-200'
                    : 'bg-rose-100 text-rose-900 dark:bg-rose-950/70 dark:text-rose-200'
                }`}
              >
                {testResult.ok ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                ) : (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                )}
                <span className="leading-snug">{testResult.message}</span>
              </div>
            )}
          </section>

          {/* ==================== 2. RADAR-BENACHRICHTIGUNGEN ==================== */}
          <section className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">
              Schnäppchen-Radar Benachrichtigungen
            </h3>
            <button
              id="toggle-radar-notifications"
              type="button"
              role="switch"
              aria-checked={settings.radarNotificationsEnabled}
              onClick={() => void handleToggleNotifications()}
              className="flex min-h-[52px] w-full items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-stone-50/80 px-3.5 py-2.5 text-left transition-colors hover:bg-stone-100 dark:border-stone-800 dark:bg-stone-900/50"
            >
              <div className="flex items-center gap-2.5">
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                    settings.radarNotificationsEnabled
                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                      : 'bg-stone-200 text-stone-600 dark:bg-stone-800 dark:text-stone-400'
                  }`}
                >
                  <Bell className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-xs font-bold text-stone-900 dark:text-stone-100">
                    Lokale Browser-Benachrichtigung
                  </p>
                  <p className="text-[11px] text-stone-500 dark:text-stone-400">
                    {notifPermission === 'unsupported'
                      ? 'Von diesem Browser nicht unterstützt'
                      : notifPermission === 'denied'
                        ? 'Im Browser blockiert – in Website-Einstellungen freigeben'
                        : settings.radarNotificationsEnabled
                          ? 'Aktiv – meldet Radar-Treffer direkt nach PDF-Import'
                          : 'Optional bei neuen Radar-Treffern nach Prospekt-Import'}
                  </p>
                </div>
              </div>
              <span
                className={`relative inline-flex h-6.5 w-11 shrink-0 items-center rounded-full transition-colors ${
                  settings.radarNotificationsEnabled
                    ? 'bg-emerald-600'
                    : 'bg-stone-300 dark:bg-stone-700'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 rounded-full bg-white shadow-xs transition-transform ${
                    settings.radarNotificationsEnabled ? 'translate-x-5' : 'translate-x-1'
                  }`}
                />
              </span>
            </button>
          </section>

          {/* ==================== 3. DARSTELLUNG & MIX ==================== */}
          <section className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">
              Darstellung
            </h3>
            <div className="grid grid-cols-3 gap-2">
              {themeOptions.map((opt) => {
                const Icon = opt.icon
                const active = settings.theme === opt.id
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onUpdateSettings({ ...settings, theme: opt.id })}
                    className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border text-xs font-bold transition-all ${
                      active
                        ? 'border-emerald-700 bg-emerald-700 text-white dark:bg-emerald-600'
                        : 'border-stone-200 bg-stone-50 text-stone-700 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-300'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{opt.label}</span>
                  </button>
                )
              })}
            </div>
          </section>

          <section className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">
              Mix aus Stammgerichten & Neuem
            </h3>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              Wie viele Variationen oder neue Entdeckungen (inkl. Gemini KI) pro Planung einstreuen?
            </p>
            <div className="grid grid-cols-3 gap-2">
              {[
                { val: 0, label: 'Nur Stamm' },
                { val: 1, label: '1 Neu/Var.' },
                { val: 2, label: '2 Neu/Var.' },
              ].map((opt) => {
                const active = settings.discoverySlotsPerPlan === opt.val
                return (
                  <button
                    key={opt.val}
                    type="button"
                    onClick={() =>
                      onUpdateSettings({ ...settings, discoverySlotsPerPlan: opt.val })
                    }
                    className={`min-h-[44px] rounded-xl border text-xs font-bold transition-all ${
                      active
                        ? 'border-emerald-700 bg-emerald-700 text-white dark:bg-emerald-600'
                        : 'border-stone-200 bg-stone-50 text-stone-700 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                )
              })}
            </div>
          </section>

          {/* ==================== 4. LAUFWEG IM SUPERMARKT ==================== */}
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                Laufweg im Supermarkt
              </h3>
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({
                    ...settings,
                    aisleOrder: [...DEFAULT_AISLE_ORDER],
                  })
                }
                className="text-xs font-semibold text-emerald-700 dark:text-emerald-400"
              >
                Standard
              </button>
            </div>
            <div className="space-y-1.5">
              {settings.aisleOrder.map((catId: AisleCategoryId, index: number) => {
                const cat = AISLE_CATEGORIES[catId]
                return (
                  <div
                    key={catId}
                    className="flex items-center justify-between gap-2 rounded-xl border border-stone-200 bg-stone-50/70 px-3 py-2 dark:border-stone-800 dark:bg-stone-900/50"
                  >
                    <span className="flex items-center gap-2 text-xs font-semibold text-stone-800 dark:text-stone-200">
                      <span className="w-4 text-stone-400 tabular-nums">{index + 1}.</span>
                      <span>{cat.emoji}</span>
                      <span>{cat.label}</span>
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={index === 0}
                        onClick={() => moveAisle(index, -1)}
                        aria-label={`${cat.label} nach oben`}
                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-600 disabled:opacity-35 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-300"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={index === settings.aisleOrder.length - 1}
                        onClick={() => moveAisle(index, 1)}
                        aria-label={`${cat.label} nach unten`}
                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-600 disabled:opacity-35 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-300"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          </section>

          {/* ==================== 5. LOKALES BACKUP & DEMO-RESET ==================== */}
          <section className="space-y-2.5 border-t border-stone-200 pt-4 dark:border-stone-800">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                Lokales Backup (Export & Import)
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-stone-500 dark:text-stone-400">
                Sichere alle Stammgerichte, Bewertungen, Radar-Artikel, Reste und Einstellungen als
                kleine JSON-Datei – ideal zum Gerätewechsel oder Abgleich in der Familie.
              </p>
            </div>

            <div className="space-y-2">
              <button
                id="btn-backup-export"
                type="button"
                onClick={handleExport}
                className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-emerald-700/30 bg-emerald-50 px-3 text-xs font-bold text-emerald-900 hover:bg-emerald-100 active:scale-[0.99] dark:border-emerald-700/70 dark:bg-emerald-950/60 dark:text-emerald-200"
              >
                <Download className="h-4 w-4" />
                <span>Daten sichern (JSON-Export)</span>
              </button>

              <label
                htmlFor="input-backup-import"
                className="flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-stone-200 bg-stone-50 px-3 text-xs font-bold text-stone-800 hover:bg-stone-100 active:scale-[0.99] dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200"
              >
                <Upload className="h-4 w-4" />
                <span>Backup wiederherstellen (JSON-Import)</span>
                <input
                  id="input-backup-import"
                  type="file"
                  accept="application/json,.json"
                  className="sr-only"
                  onChange={(e) => void handleImportFile(e)}
                />
              </label>

              {isGeminiConfigured && (
                <label className="flex min-h-[34px] cursor-pointer items-center gap-2 px-1 text-[11px] text-stone-500 dark:text-stone-400">
                  <input
                    type="checkbox"
                    checked={includeApiKeyInBackup}
                    onChange={(e) => setIncludeApiKeyInBackup(e.target.checked)}
                    className="h-3.5 w-3.5 rounded accent-emerald-700"
                  />
                  <span>Gemini API-Key im JSON-Export einschließen (Standard: aus)</span>
                </label>
              )}
            </div>

            <div className="pt-1">
              {!confirmReset ? (
                <button
                  id="btn-reset-demo"
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 text-xs font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-900/80 dark:bg-rose-950/50 dark:text-rose-300"
                >
                  <RotateCcw className="h-4 w-4" />
                  Demo-Daten zurücksetzen
                </button>
              ) : (
                <div className="space-y-2 rounded-xl border border-rose-300 bg-rose-50 p-3 dark:border-rose-800 dark:bg-rose-950/60">
                  <p className="text-xs font-semibold text-rose-900 dark:text-rose-200">
                    Alle lokalen Gerichte, Angebote und Listen auf die Demo-Daten zurücksetzen? (Dein
                    hinterlegter API-Key bleibt erhalten.)
                  </p>
                  <div className="flex gap-2">
                    <button
                      id="btn-confirm-reset-demo"
                      type="button"
                      onClick={() => {
                        onResetDemoData()
                        setConfirmReset(false)
                        onClose()
                      }}
                      className="min-h-[40px] flex-1 rounded-lg bg-rose-600 text-xs font-bold text-white hover:bg-rose-700"
                    >
                      Ja, zurücksetzen
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="min-h-[40px] rounded-lg border border-stone-300 bg-white px-3 text-xs font-semibold text-stone-700 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200"
                    >
                      Abbrechen
                    </button>
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </PortalModal>
  )
}
