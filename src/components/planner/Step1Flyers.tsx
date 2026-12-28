import {
  AlertTriangle,
  ArrowRight,
  BellRing,
  Check,
  CheckCircle2,
  Eye,
  FileUp,
  KeyRound,
  Leaf,
  Loader2,
  Plus,
  Search,
  ShoppingCart,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import { useMemo, useState, type DragEvent } from 'react'
import { PortalModal } from '../PortalModal'
import {
  AISLE_CATEGORIES,
  PRIMARY_MARKETS,
  SECONDARY_MARKETS,
  SUPERMARKETS,
} from '../../constants/markets'
import {
  aiService,
  isGeminiModelNotFoundError,
  type GeminiRuntimeConfig,
  type ParsedFlyerResult,
  type PdfParseProgress,
} from '../../services/aiService'
import type { ToastAction } from '../ToastBanner'
import { sendRadarHitNotification } from '../../services/notifications'
import { findRadarMatchesForOffers } from '../../services/scoring'
import type {
  AisleCategoryId,
  MarketFlyerState,
  OfferItem,
  RadarItem,
  RadarMatch,
  ShoppingItem,
  SupermarketId,
} from '../../types'
import {
  addDaysIso,
  createId,
  formatEuro,
  formatGermanDate,
  isFlyerActive,
  normalizeKey,
  toIsoDate,
} from '../../utils/dateAndFormat'

interface Step1FlyersProps {
  flyers: Record<SupermarketId, MarketFlyerState>
  radarItems: RadarItem[]
  shoppingItems: ShoppingItem[]
  geminiConfig: GeminiRuntimeConfig
  radarNotificationsEnabled: boolean
  onUpdateFlyer: (market: SupermarketId, flyer: MarketFlyerState) => void
  onDeleteOffer: (market: SupermarketId, offerId: string) => void
  onClearFlyer: (market: SupermarketId) => void
  onAddManualOffer: (market: SupermarketId, offer: OfferItem) => void
  onAddOfferToShoppingList: (offer: OfferItem) => void
  onOpenSettings: (options?: { reloadModels?: boolean }) => void
  onGeminiModelNotFound?: (message: string) => void
  onNext: () => void
  onToast: (text: string, tone?: 'success' | 'info' | 'warning', action?: ToastAction) => void
}

export function Step1Flyers({
  flyers,
  radarItems,
  shoppingItems,
  geminiConfig,
  radarNotificationsEnabled,
  onUpdateFlyer,
  onDeleteOffer,
  onClearFlyer,
  onAddManualOffer,
  onAddOfferToShoppingList,
  onOpenSettings,
  onGeminiModelNotFound,
  onNext,
  onToast,
}: Step1FlyersProps) {
  const [uploadingMarket, setUploadingMarket] = useState<SupermarketId | null>(null)
  const [parseProgress, setParseProgress] = useState<PdfParseProgress | null>(null)
  const [dragMarket, setDragMarket] = useState<SupermarketId | null>(null)
  const [inspectMarket, setInspectMarket] = useState<SupermarketId | null>(null)

  // Vorschau-Dialog vor dem Übernehmen extrahierter PDF-Angebote
  const [pendingImport, setPendingImport] = useState<ParsedFlyerResult | null>(null)
  const [previewSearch, setPreviewSearch] = useState('')

  // Prominentes Treffer-Banner direkt nach einem Import
  const [recentRadarBanner, setRecentRadarBanner] = useState<{
    market: SupermarketId
    matches: RadarMatch[]
  } | null>(null)

  // Manuelles Angebot hinzufügen im Detail-Sheet
  const [showAddOffer, setShowAddOffer] = useState(false)
  const [newTitle, setNewTitle] = useState('')
  const [newPrice, setNewPrice] = useState('')
  const [newRegular, setNewRegular] = useState('')
  const [newCategory, setNewCategory] = useState<AisleCategoryId>('produce')

  const isGeminiActive = aiService.isGeminiConfigured(geminiConfig)

  const handlePdfFile = async (market: SupermarketId, file: File | null | undefined) => {
    if (!file) return
    setUploadingMarket(market)
    setParseProgress({
      stage: 'reading',
      percent: 8,
      message: `Starte Auswertung für ${SUPERMARKETS[market].name}…`,
    })

    try {
      const parsed = await aiService.parseFlyerPdf(file, market, geminiConfig, (progress) => {
        setParseProgress(progress)
      })
      if (parsed.offers.length === 0) {
        onToast(
          `Keine Lebensmittel-Angebote in „${file.name}“ erkannt. Bitte prüfe die PDF-Datei.`,
          'warning',
        )
      } else {
        setPreviewSearch('')
        setPendingImport(parsed)
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Fehler beim Verarbeiten der Prospekt-PDF.'
      if (isGeminiModelNotFoundError(err)) {
        if (onGeminiModelNotFound) {
          onGeminiModelNotFound(msg)
        } else {
          onToast(msg, 'warning', {
            label: 'Einstellungen öffnen & neu laden',
            onClick: () => onOpenSettings({ reloadModels: true }),
          })
        }
      } else {
        onToast(msg, 'warning')
      }
    } finally {
      setUploadingMarket(null)
      setParseProgress(null)
    }
  }

  const handleConfirmPendingImport = () => {
    if (!pendingImport) return
    const { market, sourceFileName, validFrom, validUntil, offers, parserMode } = pendingImport

    onUpdateFlyer(market, {
      market,
      lastUploadedAt: toIsoDate(),
      sourceFileName,
      validFrom,
      validUntil,
      parserMode,
      offers,
    })

    // Unmittelbarer Schnäppchen-Radar-Abgleich
    const hits = findRadarMatchesForOffers(radarItems, offers)
    if (hits.length > 0) {
      setRecentRadarBanner({ market, matches: hits })
      if (radarNotificationsEnabled) {
        sendRadarHitNotification(market, hits)
      }
      onToast(
        `${offers.length} Angebote für ${SUPERMARKETS[market].name} übernommen · ${hits.length} Radar-Treffer!`,
        'success',
      )
    } else {
      onToast(
        `${offers.length} Angebote für ${SUPERMARKETS[market].name} übernommen!`,
        'success',
      )
    }

    setPendingImport(null)
  }

  const handleRemovePendingOffer = (offerId: string) => {
    setPendingImport((prev) =>
      prev ? { ...prev, offers: prev.offers.filter((o) => o.id !== offerId) } : null,
    )
  }

  const pendingPreviewOffers = useMemo(() => {
    if (!pendingImport) return []
    const q = previewSearch.trim().toLowerCase()
    if (!q) return pendingImport.offers
    return pendingImport.offers.filter(
      (o) =>
        o.title.toLowerCase().includes(q) ||
        (o.brand ?? '').toLowerCase().includes(q) ||
        AISLE_CATEGORIES[o.category].label.toLowerCase().includes(q),
    )
  }, [pendingImport, previewSearch])

  const pendingRadarHitCount = useMemo(() => {
    if (!pendingImport) return 0
    return findRadarMatchesForOffers(radarItems, pendingImport.offers).length
  }, [pendingImport, radarItems])

  const handleDrop = (market: SupermarketId, e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setDragMarket(null)
    const file = e.dataTransfer.files?.[0]
    if (file) {
      void handlePdfFile(market, file)
    }
  }

  const handleCreateManualOffer = () => {
    if (!inspectMarket || !newTitle.trim()) return
    const priceNum = Number.parseFloat(newPrice.replace(',', '.'))
    const regularNum = Number.parseFloat(newRegular.replace(',', '.'))
    if (Number.isNaN(priceNum) || priceNum <= 0) {
      onToast('Bitte einen gültigen Angebotspreis eingeben.', 'warning')
      return
    }
    const today = toIsoDate()
    const validUntil = flyers[inspectMarket].validUntil ?? addDaysIso(today, 6)
    const cleanTitle = newTitle.trim()
    const offer: OfferItem = {
      id: createId(`manual_${inspectMarket}`),
      market: inspectMarket,
      store: inspectMarket,
      name: cleanTitle,
      unitOrAmount: 'Aktionspackung',
      normalizedCategory: newCategory,
      isVegetarianLikely: newCategory !== 'protein',
      title: cleanTitle,
      normalizedKey: normalizeKey(cleanTitle.split('(')[0]),
      keywords: cleanTitle.toLowerCase().split(/\s+/).filter(Boolean),
      price: Math.round(priceNum * 100) / 100,
      regularPrice:
        !Number.isNaN(regularNum) && regularNum > priceNum
          ? Math.round(regularNum * 100) / 100
          : Math.round(priceNum * 1.3 * 100) / 100,
      packageSize: 1,
      packageUnit: 'Stück',
      unitText: 'Aktionspackung',
      category: newCategory,
      validFrom: today,
      validTo: validUntil,
      validUntil,
    }
    onAddManualOffer(inspectMarket, offer)

    const hits = findRadarMatchesForOffers(radarItems, [offer])
    if (hits.length > 0) {
      setRecentRadarBanner({ market: inspectMarket, matches: hits })
      if (radarNotificationsEnabled) {
        sendRadarHitNotification(inspectMarket, hits)
      }
    }

    setNewTitle('')
    setNewPrice('')
    setNewRegular('')
    setShowAddOffer(false)
    onToast(`Angebot „${cleanTitle}“ hinzugefügt.`, 'success')
  }

  const isOfferAlreadyInShoppingList = (offer: OfferItem) =>
    shoppingItems.some(
      (s) =>
        s.source === 'radar' &&
        s.market === offer.market &&
        (s.offerTitle === offer.title || s.name === offer.title),
    )

  const renderMarketCard = (market: SupermarketId) => {
    const meta = SUPERMARKETS[market]
    const flyer = flyers[market]
    const active = flyer.offers.length > 0 && isFlyerActive(flyer.validUntil)
    const expired = flyer.offers.length > 0 && !isFlyerActive(flyer.validUntil)
    const isUploading = uploadingMarket === market
    const isDragging = dragMarket === market

    return (
      <div
        key={market}
        onDragOver={(e) => {
          e.preventDefault()
          setDragMarket(market)
        }}
        onDragLeave={() => setDragMarket(null)}
        onDrop={(e) => handleDrop(market, e)}
        className={`rounded-2xl border p-3.5 transition-all ${
          isDragging
            ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40'
            : 'border-stone-200/90 bg-white shadow-2xs dark:border-stone-800 dark:bg-[#1a1f1c]'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`inline-block h-2.5 w-2.5 rounded-full ${meta.accentBg}`} />
              <h3 className="text-[15px] font-bold text-stone-900 dark:text-stone-100">
                {meta.name}
              </h3>
              {active ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                  <CheckCircle2 className="h-3 w-3" />
                  Aktuell
                </span>
              ) : expired ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                  <AlertTriangle className="h-3 w-3" />
                  Abgelaufen
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-semibold text-stone-600 dark:bg-stone-800 dark:text-stone-400">
                  <AlertTriangle className="h-3 w-3" />
                  Leer
                </span>
              )}
              {flyer.parserMode === 'gemini' && (
                <span className="inline-flex items-center gap-0.5 rounded-full bg-sky-100 px-1.5 py-0.5 text-[10px] font-bold text-sky-800 dark:bg-sky-950 dark:text-sky-300">
                  <Sparkles className="h-2.5 w-2.5" />
                  Gemini
                </span>
              )}
            </div>

            <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">
              {flyer.offers.length > 0 ? (
                <>
                  <strong className="font-semibold text-stone-700 tabular-nums dark:text-stone-200">
                    {flyer.offers.length} Artikel
                  </strong>{' '}
                  · gültig bis {formatGermanDate(flyer.validUntil)}
                </>
              ) : (
                'Keine Angebote geladen – PDF hochladen oder manuell anlegen'
              )}
            </p>
          </div>

          <button
            id={`btn-inspect-flyer-${market}`}
            type="button"
            onClick={() => {
              setInspectMarket(market)
              setShowAddOffer(false)
            }}
            className="flex min-h-[40px] shrink-0 items-center gap-1 rounded-xl border border-stone-200 px-2.5 text-xs font-semibold text-stone-700 transition-colors hover:bg-stone-100 active:scale-95 dark:border-stone-700 dark:text-stone-200 dark:hover:bg-stone-800"
          >
            <Eye className="h-3.5 w-3.5" />
            Ansehen
          </button>
        </div>

        {/* Fortschrittsanzeige während PDF-Extraktion */}
        {isUploading && parseProgress && (
          <div className="mt-3 space-y-1.5 rounded-xl border border-emerald-200 bg-emerald-50/80 p-2.5 dark:border-emerald-800/80 dark:bg-emerald-950/50">
            <div className="flex items-center justify-between gap-2 text-xs font-semibold text-emerald-900 dark:text-emerald-200">
              <span className="flex items-center gap-1.5">
                <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                <span className="leading-snug">{parseProgress.message}</span>
              </span>
              <span className="shrink-0 tabular-nums">{parseProgress.percent}%</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-emerald-200/70 dark:bg-emerald-900">
              <div
                className="h-full rounded-full bg-emerald-600 transition-all duration-300 dark:bg-emerald-400"
                style={{ width: `${parseProgress.percent}%` }}
              />
            </div>
          </div>
        )}

        <div className="mt-3 flex items-center gap-2">
          <label
            htmlFor={`pdf-upload-${market}`}
            className={`flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed px-3 py-2 text-xs font-semibold transition-colors active:scale-[0.99] ${
              isUploading
                ? 'pointer-events-none border-emerald-400 bg-emerald-50 text-emerald-800 opacity-75 dark:bg-emerald-950/60 dark:text-emerald-200'
                : 'border-stone-300 bg-stone-50/80 text-stone-700 hover:border-emerald-500 hover:bg-emerald-50/50 dark:border-stone-700 dark:bg-stone-900/50 dark:text-stone-200 dark:hover:border-emerald-600'
            }`}
          >
            <input
              id={`pdf-upload-${market}`}
              type="file"
              accept="application/pdf,.pdf"
              disabled={uploadingMarket !== null}
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0]
                void handlePdfFile(market, file)
                e.target.value = ''
              }}
            />
            {isUploading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Extrahiere Lebensmittel…</span>
              </>
            ) : (
              <>
                <FileUp className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
                <span>
                  Prospekt (PDF) hochladen{isGeminiActive ? ' · Gemini' : ''}
                </span>
              </>
            )}
          </label>

          {flyer.offers.length > 0 && (
            <button
              type="button"
              disabled={uploadingMarket !== null}
              onClick={() => {
                onClearFlyer(market)
                onToast(`Angebote für ${meta.name} geleert.`, 'info')
              }}
              aria-label={`Angebote von ${meta.name} löschen`}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-stone-200 text-stone-500 transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600 active:scale-95 disabled:opacity-40 dark:border-stone-700 dark:text-stone-400 dark:hover:bg-rose-950/50 dark:hover:text-rose-300"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    )
  }

  const inspectedFlyer = inspectMarket ? flyers[inspectMarket] : null

  return (
    <section className="animate-fade-in space-y-4">
      {/* KI-Status-Hinweis */}
      <div
        className={`flex items-center justify-between gap-2.5 rounded-2xl px-3.5 py-2.5 text-xs ${
          isGeminiActive
            ? 'bg-emerald-50/95 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200'
            : 'border border-stone-200/80 bg-white text-stone-700 dark:border-stone-800 dark:bg-[#1a1f1c] dark:text-stone-300'
        }`}
      >
        <div className="flex min-w-0 items-start gap-2">
          <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
          <p className="leading-snug">
            {isGeminiActive ? (
              <>
                <strong>Gemini aktiv ({geminiConfig.model})</strong> – PDFs werden direkt lokal
                ausgelesen (ohne Non-Food, keine Roh-PDF gespeichert).
              </>
            ) : (
              <>
                <strong>Demo-/Offline-Modus:</strong> Für echten PDF-Prospekt-Import deinen
                persönlichen Gemini API-Key hinterlegen.
              </>
            )}
          </p>
        </div>
        {!isGeminiActive && (
          <button
            id="btn-setup-gemini-shortcut"
            type="button"
            onClick={() => onOpenSettings()}
            className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-xl bg-emerald-700 px-2.5 text-[11px] font-bold text-white hover:bg-emerald-800 active:scale-95"
          >
            <KeyRound className="h-3.5 w-3.5" />
            API-Key
          </button>
        )}
      </div>

      {/* Prominentes Radar-Treffer-Banner direkt nach PDF-Import */}
      {recentRadarBanner && recentRadarBanner.matches.length > 0 && (
        <div
          id="banner-post-import-radar"
          className="animate-slide-up space-y-2.5 rounded-2xl border-2 border-red-400/80 bg-red-50/85 p-3.5 shadow-sm dark:border-red-700/80 dark:bg-red-950/40"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-red-600 text-white">
                <BellRing className="h-4 w-4" />
              </span>
              <div>
                <h3 className="text-sm font-extrabold text-red-950 dark:text-red-100">
                  {recentRadarBanner.matches.length} Schnäppchen-Radar{' '}
                  {recentRadarBanner.matches.length === 1 ? 'Treffer' : 'Treffer'}!
                </h3>
                <p className="text-xs text-red-800 dark:text-red-200">
                  Neu entdeckt im {SUPERMARKETS[recentRadarBanner.market].name}-Prospekt:
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setRecentRadarBanner(null)}
              aria-label="Banner schließen"
              className="flex h-9 w-9 items-center justify-center rounded-lg text-red-700 hover:bg-red-100 dark:text-red-300 dark:hover:bg-red-900/50"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="space-y-2">
            {recentRadarBanner.matches.map((match) => {
              const inList = isOfferAlreadyInShoppingList(match.offer)
              return (
                <div
                  key={`${match.radarItem.id}-${match.offer.id}`}
                  className="flex items-center justify-between gap-2 rounded-xl border border-red-200/90 bg-white px-3 py-2 dark:border-red-900/60 dark:bg-[#1a1f1c]"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${SUPERMARKETS[match.offer.market].badgeClass}`}
                      >
                        {SUPERMARKETS[match.offer.market].name}
                      </span>
                      {match.meetsTargetPrice && match.radarItem.targetPrice !== null && (
                        <span className="rounded-md bg-emerald-700 px-1.5 py-0.5 text-[10px] font-bold text-white">
                          Unter Zielpreis!
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-xs font-bold text-stone-900 dark:text-stone-100">
                      {match.offer.title}
                    </p>
                    <p className="text-[11px] tabular-nums text-stone-600 dark:text-stone-300">
                      <strong className="text-emerald-700 dark:text-emerald-400">
                        {formatEuro(match.offer.price)}
                      </strong>
                      {match.savingsVsRegular > 0
                        ? ` · Spart ${formatEuro(match.savingsVsRegular)}`
                        : ''}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={inList}
                    onClick={() => onAddOfferToShoppingList(match.offer)}
                    className={`inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-xl px-2.5 text-xs font-bold transition-all active:scale-95 ${
                      inList
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                        : 'bg-emerald-700 text-white hover:bg-emerald-800'
                    }`}
                  >
                    {inList ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        Drauf
                      </>
                    ) : (
                      <>
                        <ShoppingCart className="h-3.5 w-3.5" />
                        Auf Einkaufsliste
                      </>
                    )}
                  </button>
                </div>
              )
            })}
          </div>
        </div>
      )}

      <div className="space-y-2.5">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">
            Primäre Wochenmärkte
          </h2>
          <span className="text-[11px] text-stone-500 dark:text-stone-400">
            Für Essensplan & Vergleich
          </span>
        </div>
        {PRIMARY_MARKETS.map(renderMarketCard)}
      </div>

      <div className="space-y-2.5">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">
            Sekundäre Märkte (Radar & Marken)
          </h2>
          <span className="text-[11px] text-stone-500 dark:text-stone-400">
            Für Schnäppchen-Radar
          </span>
        </div>
        {SECONDARY_MARKETS.map(renderMarketCard)}
      </div>

      <button
        id="btn-step1-next"
        type="button"
        onClick={onNext}
        className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-emerald-700 px-4 py-3 text-[15px] font-bold text-white shadow-sm transition-all hover:bg-emerald-800 active:scale-[0.99] dark:bg-emerald-600 dark:hover:bg-emerald-500"
      >
        <span>Weiter zur Planung</span>
        <ArrowRight className="h-4.5 w-4.5" />
      </button>

      {/* ==================== KOMPAKTE IMPORT-VORSCHAU ==================== */}
      <PortalModal open={Boolean(pendingImport)} onClose={() => setPendingImport(null)}>
        {pendingImport && (
          <div className="animate-slide-up flex max-h-[88vh] w-full max-w-md flex-col rounded-t-3xl bg-white pb-safe shadow-2xl sm:rounded-3xl dark:bg-[#1a1f1c]">
            <div className="flex items-start justify-between gap-2 border-b border-stone-200 px-4 py-3.5 dark:border-stone-800">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${SUPERMARKETS[pendingImport.market].badgeClass}`}
                  >
                    {SUPERMARKETS[pendingImport.market].name}
                  </span>
                  <span className="rounded-md bg-stone-100 px-1.5 py-0.5 text-[10px] font-bold text-stone-600 dark:bg-stone-800 dark:text-stone-300">
                    {pendingImport.parserMode === 'gemini'
                      ? `Gemini (${pendingImport.modelUsed ?? geminiConfig.model})`
                      : 'Demo-/Offline-Parser'}
                  </span>
                </div>
                <h3 className="mt-1 text-base font-extrabold text-stone-900 dark:text-stone-100">
                  {pendingImport.offers.length} Lebensmittel-Angebote erkannt
                </h3>
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  Gültig {formatGermanDate(pendingImport.validFrom)} –{' '}
                  {formatGermanDate(pendingImport.validUntil)} · Fehlerhafte Einträge einfach löschen
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPendingImport(null)}
                aria-label="Vorschau abbrechen"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {pendingRadarHitCount > 0 && (
              <div className="mx-4 mt-3 flex items-center gap-2 rounded-xl bg-red-50 px-3 py-2 text-xs font-bold text-red-800 dark:bg-red-950/60 dark:text-red-200">
                <BellRing className="h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
                <span>
                  {pendingRadarHitCount} Schnäppchen-Radar{' '}
                  {pendingRadarHitCount === 1 ? 'Treffer' : 'Treffer'} in diesem Prospekt!
                </span>
              </div>
            )}

            <div className="px-4 pt-3">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-stone-400" />
                <input
                  type="search"
                  placeholder="Erkannte Angebote durchsuchen…"
                  value={previewSearch}
                  onChange={(e) => setPreviewSearch(e.target.value)}
                  className="min-h-[40px] w-full rounded-xl border border-stone-200 bg-stone-50 pr-3 pl-9 text-xs text-stone-900 focus:border-emerald-600 focus:bg-white focus:outline-none dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
                />
              </div>
            </div>

            <div className="flex-1 space-y-1.5 overflow-y-auto px-4 py-3">
              {pendingPreviewOffers.map((offer) => (
                <div
                  key={offer.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-stone-200/80 bg-stone-50/70 px-3 py-2 dark:border-stone-800 dark:bg-stone-900/50"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs">{AISLE_CATEGORIES[offer.category].emoji}</span>
                      <p className="truncate text-xs font-bold text-stone-900 dark:text-stone-100">
                        {offer.title}
                      </p>
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-stone-500 tabular-nums dark:text-stone-400">
                      <strong className="text-emerald-700 dark:text-emerald-400">
                        {formatEuro(offer.price)}
                      </strong>
                      <span>{AISLE_CATEGORIES[offer.category].shortLabel}</span>
                      {offer.isVegetarianLikely && (
                        <span className="inline-flex items-center gap-0.5 text-emerald-700 dark:text-emerald-400">
                          <Leaf className="h-2.5 w-2.5" />
                          Veggie
                        </span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleRemovePendingOffer(offer.id)}
                    aria-label={`${offer.title} aus Vorschau entfernen`}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-stone-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60 dark:hover:text-rose-300"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>

            <div className="flex gap-2 border-t border-stone-200 p-4 dark:border-stone-800">
              <button
                type="button"
                onClick={() => setPendingImport(null)}
                className="min-h-[48px] rounded-2xl border border-stone-300 px-4 text-xs font-bold text-stone-700 hover:bg-stone-50 dark:border-stone-700 dark:text-stone-300 dark:hover:bg-stone-800"
              >
                Abbrechen
              </button>
              <button
                id="btn-confirm-pdf-import"
                type="button"
                disabled={pendingImport.offers.length === 0}
                onClick={handleConfirmPendingImport}
                className="flex min-h-[48px] flex-1 items-center justify-center gap-1.5 rounded-2xl bg-emerald-700 px-4 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-40"
              >
                <Check className="h-4 w-4" />
                <span>{pendingImport.offers.length} Angebote übernehmen</span>
              </button>
            </div>
          </div>
        )}
      </PortalModal>

      {/* ==================== DETAIL-MODAL FÜR GELADENE ANGEBOTE ==================== */}
      <PortalModal open={Boolean(inspectMarket && inspectedFlyer)} onClose={() => setInspectMarket(null)}>
        {inspectMarket && inspectedFlyer && (
          <div className="animate-slide-up flex max-h-[84vh] w-full max-w-md flex-col rounded-t-3xl bg-white pb-safe shadow-2xl sm:rounded-3xl dark:bg-[#1a1f1c]">
            <div className="flex items-center justify-between border-b border-stone-200 px-4 py-3.5 dark:border-stone-800">
              <div>
                <h3 className="text-base font-bold text-stone-900 dark:text-stone-100">
                  {SUPERMARKETS[inspectMarket].name} · Angebote ({inspectedFlyer.offers.length})
                </h3>
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  {inspectedFlyer.validUntil
                    ? `Gültig bis ${formatGermanDate(inspectedFlyer.validUntil)}`
                    : 'Noch kein Prospekt geladen'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectMarket(null)}
                aria-label="Schließen"
                className="flex h-11 w-11 items-center justify-center rounded-xl text-stone-500 hover:bg-stone-100 dark:text-stone-400 dark:hover:bg-stone-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-2 overflow-y-auto px-4 py-3">
              {showAddOffer ? (
                <div className="space-y-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/50 p-3 dark:border-emerald-900 dark:bg-emerald-950/30">
                  <p className="text-xs font-bold text-emerald-900 dark:text-emerald-200">
                    Angebot manuell hinzufügen
                  </p>
                  <input
                    type="text"
                    placeholder="Artikelname (z. B. Brokkoli 500 g)"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-900 focus:border-emerald-600 focus:outline-none dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder="Angebot (€) z. B. 1,19"
                      value={newPrice}
                      onChange={(e) => setNewPrice(e.target.value)}
                      className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-900 focus:border-emerald-600 focus:outline-none dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
                    />
                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder="Normal (€) optional"
                      value={newRegular}
                      onChange={(e) => setNewRegular(e.target.value)}
                      className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-900 focus:border-emerald-600 focus:outline-none dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
                    />
                  </div>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value as AisleCategoryId)}
                    className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-900 focus:border-emerald-600 focus:outline-none dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
                  >
                    {Object.values(AISLE_CATEGORIES).map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.emoji} {cat.label}
                      </option>
                    ))}
                  </select>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handleCreateManualOffer}
                      className="min-h-[44px] flex-1 rounded-xl bg-emerald-700 text-xs font-bold text-white hover:bg-emerald-800"
                    >
                      Speichern
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowAddOffer(false)}
                      className="min-h-[44px] rounded-xl border border-stone-300 px-3 text-xs font-semibold text-stone-700 dark:border-stone-700 dark:text-stone-300"
                    >
                      Abbrechen
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowAddOffer(true)}
                  className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-stone-300 text-xs font-semibold text-stone-700 hover:border-emerald-500 hover:text-emerald-700 dark:border-stone-700 dark:text-stone-300"
                >
                  <Plus className="h-4 w-4" />
                  Angebot manuell hinzufügen
                </button>
              )}

              {inspectedFlyer.offers.length === 0 ? (
                <p className="py-8 text-center text-sm text-stone-500 dark:text-stone-400">
                  Aktuell keine Angebote gespeichert.
                </p>
              ) : (
                inspectedFlyer.offers.map((offer) => (
                  <div
                    key={offer.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-stone-200/80 bg-stone-50/70 px-3 py-2.5 dark:border-stone-800 dark:bg-stone-900/50"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-stone-900 dark:text-stone-100">
                        {offer.title}
                      </p>
                      <p className="text-xs text-stone-500 tabular-nums dark:text-stone-400">
                        <span className="font-bold text-emerald-700 dark:text-emerald-400">
                          {formatEuro(offer.price)}
                        </span>{' '}
                        <span className="line-through opacity-75">
                          {formatEuro(offer.regularPrice)}
                        </span>{' '}
                        · {AISLE_CATEGORIES[offer.category].shortLabel}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteOffer(inspectMarket, offer.id)}
                      aria-label={`${offer.title} löschen`}
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-stone-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60 dark:hover:text-rose-300"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </PortalModal>
    </section>
  )
}
