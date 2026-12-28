import {
  BellRing,
  Check,
  Clock,
  Pencil,
  Plus,
  ShoppingCart,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { PortalModal } from '../PortalModal'
import { ALL_MARKETS, SUPERMARKETS } from '../../constants/markets'
import { findRadarMatches } from '../../services/scoring'
import type {
  MarketFlyerState,
  OfferItem,
  RadarItem,
  ShoppingItem,
  SupermarketId,
} from '../../types'
import { createId, formatEuro, formatGermanDate, toIsoDate } from '../../utils/dateAndFormat'

interface RadarTabProps {
  radarItems: RadarItem[]
  flyers: Record<SupermarketId, MarketFlyerState>
  shoppingItems: ShoppingItem[]
  onAddRadarItem: (item: RadarItem) => void
  onUpdateRadarItem: (item: RadarItem) => void
  onDeleteRadarItem: (id: string) => void
  onAddOfferToShoppingList: (offer: OfferItem) => void
  onToast: (text: string, tone?: 'success' | 'info' | 'warning') => void
}

const TARGET_WINDOWS = ['Diese Woche', 'In 2 Wochen', 'In 3 Wochen', 'In 1 Monat', 'Auf Vorrat']

export function RadarTab({
  radarItems,
  flyers,
  shoppingItems,
  onAddRadarItem,
  onUpdateRadarItem,
  onDeleteRadarItem,
  onAddOfferToShoppingList,
  onToast,
}: RadarTabProps) {
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<RadarItem | null>(null)
  const [name, setName] = useState('')
  const [keywordsText, setKeywordsText] = useState('')
  const [targetWindow, setTargetWindow] = useState('In 1 Monat')
  const [targetPriceText, setTargetPriceText] = useState('')
  const [preferredMarkets, setPreferredMarkets] = useState<SupermarketId[]>([...ALL_MARKETS])
  const [notes, setNotes] = useState('')

  const allMatches = useMemo(
    () => findRadarMatches(radarItems, flyers),
    [radarItems, flyers],
  )

  const openCreate = () => {
    setEditing(null)
    setName('')
    setKeywordsText('')
    setTargetWindow('In 1 Monat')
    setTargetPriceText('')
    setPreferredMarkets([...ALL_MARKETS])
    setNotes('')
    setModalOpen(true)
  }

  const openEdit = (item: RadarItem) => {
    setEditing(item)
    setName(item.name)
    setKeywordsText(item.keywords.join(', '))
    setTargetWindow(item.targetWindow)
    setTargetPriceText(item.targetPrice !== null ? String(item.targetPrice).replace('.', ',') : '')
    setPreferredMarkets(item.preferredMarkets)
    setNotes(item.notes ?? '')
    setModalOpen(true)
  }

  const toggleMarket = (market: SupermarketId) => {
    setPreferredMarkets((prev) =>
      prev.includes(market) ? prev.filter((m) => m !== market) : [...prev, market],
    )
  }

  const handleSave = () => {
    const cleanName = name.trim()
    if (!cleanName) {
      onToast('Bitte einen Artikelnamen eingeben.', 'warning')
      return
    }
    const parsedPrice = targetPriceText.trim()
      ? Number.parseFloat(targetPriceText.replace(',', '.'))
      : null
    const keywords = keywordsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)

    const payload: RadarItem = {
      id: editing ? editing.id : createId('rad'),
      name: cleanName,
      keywords: keywords.length > 0 ? keywords : [cleanName.toLowerCase()],
      targetWindow,
      targetPrice: parsedPrice !== null && !Number.isNaN(parsedPrice) && parsedPrice > 0 ? parsedPrice : null,
      preferredMarkets: preferredMarkets.length > 0 ? preferredMarkets : [...ALL_MARKETS],
      notes: notes.trim() || undefined,
      createdAt: editing ? editing.createdAt : toIsoDate(),
    }

    if (editing) {
      onUpdateRadarItem(payload)
      onToast(`Radar-Artikel „${cleanName}“ aktualisiert.`, 'success')
    } else {
      onAddRadarItem(payload)
      onToast(`„${cleanName}“ wird jetzt im Schnäppchen-Radar überwacht.`, 'success')
    }
    setModalOpen(false)
  }

  const isOfferAlreadyInList = (offer: OfferItem) =>
    shoppingItems.some(
      (s) =>
        s.source === 'radar' &&
        s.market === offer.market &&
        (s.offerTitle === offer.title || s.name === offer.title),
    )

  return (
    <div className="animate-fade-in space-y-4">
      {/* Kopf-Banner */}
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-stone-200/90 bg-white p-3.5 shadow-2xs dark:border-stone-800 dark:bg-[#1a1f1c]">
        <div>
          <p className="text-sm font-bold text-stone-900 dark:text-stone-100">
            {allMatches.length > 0 ? (
              <span className="text-amber-700 dark:text-amber-400">
                {allMatches.length} {allMatches.length === 1 ? 'Treffer' : 'Treffer'} in Prospekten!
              </span>
            ) : (
              'Keine aktuellen Treffer'
            )}
          </p>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            Abgleich gegen Aldi Süd, Lidl, Kaufland & Netto
          </p>
        </div>

        <button
          id="btn-add-radar"
          type="button"
          onClick={openCreate}
          className="flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 text-xs font-bold text-white shadow-xs hover:bg-emerald-800 active:scale-95 dark:bg-emerald-600"
        >
          <Plus className="h-4 w-4" />
          <span>Beobachten</span>
        </button>
      </div>

      {/* Radar-Karten */}
      {radarItems.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-stone-300 bg-white px-5 py-10 text-center dark:border-stone-700 dark:bg-[#1a1f1c]">
          <p className="text-sm font-bold text-stone-800 dark:text-stone-100">
            Noch keine Artikel im Radar
          </p>
          <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">
            Lege Vorratsartikel wie Kaffee, Olivenöl oder Nutella an, die du demnächst im Angebot kaufen möchtest.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {radarItems.map((item) => {
            const itemMatches = allMatches.filter((m) => m.radarItem.id === item.id)

            return (
              <article
                key={item.id}
                className={`rounded-2xl border p-3.5 shadow-2xs ${
                  itemMatches.length > 0
                    ? 'border-amber-300/90 bg-white dark:border-amber-700/80 dark:bg-[#1a1f1c]'
                    : 'border-stone-200/90 bg-white dark:border-stone-800 dark:bg-[#1a1f1c]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h3 className="text-[16px] font-bold text-stone-900 dark:text-stone-100">
                        {item.name}
                      </h3>
                      {itemMatches.length > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500 px-2 py-0.5 text-[11px] font-bold text-white">
                          <BellRing className="h-3 w-3" />
                          {itemMatches.length} {itemMatches.length === 1 ? 'Treffer' : 'Treffer'}
                        </span>
                      )}
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-stone-500 dark:text-stone-400">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {item.targetWindow}
                      </span>
                      {item.targetPrice !== null && (
                        <span className="font-semibold text-stone-700 tabular-nums dark:text-stone-200">
                          Zielpreis ≤ {formatEuro(item.targetPrice)}
                        </span>
                      )}
                    </div>

                    {item.notes && (
                      <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">{item.notes}</p>
                    )}

                    <div className="mt-2 flex flex-wrap gap-1">
                      {item.preferredMarkets.map((m) => (
                        <span
                          key={m}
                          className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${SUPERMARKETS[m].badgeClass}`}
                        >
                          {SUPERMARKETS[m].name}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(item)}
                      aria-label={`${item.name} bearbeiten`}
                      className="flex h-10 w-10 items-center justify-center rounded-lg text-stone-500 hover:bg-stone-100 dark:text-stone-400 dark:hover:bg-stone-800"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteRadarItem(item.id)
                        onToast(`„${item.name}“ vom Radar entfernt.`, 'info')
                      }}
                      aria-label={`${item.name} löschen`}
                      className="flex h-10 w-10 items-center justify-center rounded-lg text-stone-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60 dark:hover:text-rose-300"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Treffer-Angebote */}
                {itemMatches.length > 0 && (
                  <div className="mt-3 space-y-2 border-t border-stone-100 pt-3 dark:border-stone-800">
                    {itemMatches.map((match) => {
                      const inList = isOfferAlreadyInList(match.offer)
                      const marketMeta = SUPERMARKETS[match.offer.market]
                      return (
                        <div
                          key={match.offer.id}
                          className="rounded-xl border border-amber-200/90 bg-amber-50/70 p-2.5 dark:border-amber-900/70 dark:bg-amber-950/35"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${marketMeta.badgeClass}`}
                                >
                                  {marketMeta.name}
                                </span>
                                {match.meetsTargetPrice && item.targetPrice !== null && (
                                  <span className="inline-flex items-center gap-0.5 rounded-md bg-emerald-700 px-1.5 py-0.5 text-[10px] font-bold text-white">
                                    <Sparkles className="h-2.5 w-2.5" />
                                    Unter Zielpreis!
                                  </span>
                                )}
                              </div>
                              <p className="mt-1 text-xs font-bold text-stone-900 dark:text-stone-100">
                                {match.offer.title}
                              </p>
                              <p className="text-[11px] text-stone-600 tabular-nums dark:text-stone-300">
                                <strong className="text-emerald-700 dark:text-emerald-400">
                                  {formatEuro(match.offer.price)}
                                </strong>{' '}
                                <span className="line-through opacity-70">
                                  {formatEuro(match.offer.regularPrice)}
                                </span>{' '}
                                · Spart {formatEuro(match.savingsVsRegular)} · bis{' '}
                                {formatGermanDate(match.offer.validUntil)}
                              </p>
                            </div>
                          </div>

                          <button
                            id={`btn-radar-add-to-list-${match.offer.id}`}
                            type="button"
                            disabled={inList}
                            onClick={() => onAddOfferToShoppingList(match.offer)}
                            className={`mt-2 flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-bold transition-all active:scale-[0.99] ${
                              inList
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                : 'bg-emerald-700 text-white hover:bg-emerald-800 dark:bg-emerald-600'
                            }`}
                          >
                            {inList ? (
                              <>
                                <Check className="h-4 w-4" />
                                <span>Auf Einkaufsliste</span>
                              </>
                            ) : (
                              <>
                                <ShoppingCart className="h-4 w-4" />
                                <span>Auf Einkaufsliste setzen</span>
                              </>
                            )}
                          </button>
                        </div>
                      )
                    })}
                  </div>
                )}
              </article>
            )
          })}
        </div>
      )}

      {/* Modal: Radar-Artikel anlegen/bearbeiten */}
      <PortalModal open={modalOpen} onClose={() => setModalOpen(false)}>
        <div className="animate-slide-up flex max-h-[85vh] w-full max-w-md flex-col rounded-t-3xl bg-white pb-safe shadow-2xl sm:rounded-3xl dark:bg-[#1a1f1c]">
            <div className="flex items-center justify-between border-b border-stone-200 px-4 py-3.5 dark:border-stone-800">
              <h2 className="text-base font-bold text-stone-900 dark:text-stone-100">
                {editing ? 'Radar-Artikel bearbeiten' : 'Neuer Radar-Artikel'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Schließen"
                className="flex h-11 w-11 items-center justify-center rounded-xl text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-3.5 overflow-y-auto px-4 py-3.5">
              <div>
                <label className="mb-1 block text-xs font-bold text-stone-700 dark:text-stone-300">
                  Artikelname *
                </label>
                <input
                  type="text"
                  placeholder="z. B. Nutella, Olivenöl, Kaffee"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-900 focus:border-emerald-600 focus:outline-none dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-stone-700 dark:text-stone-300">
                  Suchbegriffe (Komma-getrennt, optional)
                </label>
                <input
                  type="text"
                  placeholder="z. B. dallmayr, lavazza, bohnen"
                  value={keywordsText}
                  onChange={(e) => setKeywordsText(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-900 focus:border-emerald-600 focus:outline-none dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-stone-700 dark:text-stone-300">
                    Zielzeitraum
                  </label>
                  <select
                    value={targetWindow}
                    onChange={(e) => setTargetWindow(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-2.5 text-sm text-stone-900 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
                  >
                    {TARGET_WINDOWS.map((w) => (
                      <option key={w} value={w}>
                        {w}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-stone-700 dark:text-stone-300">
                    Zielpreis € (optional)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="z. B. 2,99"
                    value={targetPriceText}
                    onChange={(e) => setTargetPriceText(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-900 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
                  />
                </div>
              </div>

              <div>
                <p className="mb-1.5 text-xs font-bold text-stone-700 dark:text-stone-300">
                  Bevorzugte Märkte
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {ALL_MARKETS.map((market) => {
                    const selected = preferredMarkets.includes(market)
                    return (
                      <button
                        key={market}
                        type="button"
                        onClick={() => toggleMarket(market)}
                        className={`min-h-[44px] rounded-xl border px-3 text-xs font-bold transition-all ${
                          selected
                            ? 'border-emerald-700 bg-emerald-700 text-white dark:bg-emerald-600'
                            : 'border-stone-200 bg-stone-50 text-stone-700 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-300'
                        }`}
                      >
                        {SUPERMARKETS[market].name}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-stone-700 dark:text-stone-300">
                  Notiz (optional)
                </label>
                <input
                  type="text"
                  placeholder="z. B. 450 g Glas auf Vorrat"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-900 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
                />
              </div>
            </div>

            <div className="border-t border-stone-200 p-4 dark:border-stone-800">
              <button
                type="button"
                onClick={handleSave}
                className="min-h-[48px] w-full rounded-2xl bg-emerald-700 text-sm font-bold text-white hover:bg-emerald-800"
              >
                {editing ? 'Änderungen speichern' : 'Zum Radar hinzufügen'}
              </button>
            </div>
        </div>
      </PortalModal>
    </div>
  )
}
