import {
  CalendarDays,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Eye,
  Plus,
  Share2,
  ShoppingBag,
  Smartphone,
  Tag,
  Trash2,
} from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import {
  AISLE_CATEGORIES,
  SHOPPING_GROUP_LABELS,
  SUPERMARKETS,
} from '../../constants/markets'
import { useWakeLock } from '../../hooks/useWakeLock'
import {
  copyTextToClipboard,
  formatShoppingListForWhatsApp,
  groupShoppingItems,
  shareShoppingListViaWhatsApp,
} from '../../services/whatsappFormatter'
import type {
  AisleCategoryId,
  ShoppingItem,
  ShoppingListState,
  ShoppingSupermarketGroup,
} from '../../types'
import {
  createId,
  formatEuro,
  formatWeekdayDate,
  isValidIsoDate,
  normalizeKey,
} from '../../utils/dateAndFormat'

interface ShoppingTabProps {
  shoppingList: ShoppingListState
  aisleOrder: AisleCategoryId[]
  onToggleItem: (itemId: string) => void
  onDeleteItem: (itemId: string) => void
  onAddManualItem: (item: ShoppingItem) => void
  onClearChecked: () => void
  onGoToPlanner: () => void
  onToast: (text: string, tone?: 'success' | 'info' | 'warning') => void
}

export function ShoppingTab({
  shoppingList,
  aisleOrder,
  onToggleItem,
  onDeleteItem,
  onAddManualItem,
  onClearChecked,
  onGoToPlanner,
  onToast,
}: ShoppingTabProps) {
  const wakeLock = useWakeLock()
  const [includeCheckedInWhatsApp, setIncludeCheckedInWhatsApp] = useState(false)
  const [showWhatsAppPreview, setShowWhatsAppPreview] = useState(false)
  const [showCheckedSection, setShowCheckedSection] = useState(false)

  // Quick-Add Zustand
  const [quickName, setQuickName] = useState('')
  const [quickQty, setQuickQty] = useState('')
  const [quickMarket, setQuickMarket] = useState<ShoppingSupermarketGroup>('aldi_sued')
  const [quickCategory, setQuickCategory] = useState<AisleCategoryId>('drinks_misc')
  const [showQuickOptions, setShowQuickOptions] = useState(false)

  const openItems = useMemo(
    () => shoppingList.items.filter((i) => !i.checked),
    [shoppingList.items],
  )
  const checkedItems = useMemo(
    () => shoppingList.items.filter((i) => i.checked),
    [shoppingList.items],
  )

  const groupedOpen = useMemo(
    () => groupShoppingItems(openItems, aisleOrder),
    [openItems, aisleOrder],
  )

  const openTotalPrice = useMemo(
    () => openItems.reduce((sum, item) => sum + item.estimatedPrice, 0),
    [openItems],
  )
  const totalSavings = useMemo(
    () => shoppingList.items.reduce((sum, item) => sum + item.offerSavings, 0),
    [shoppingList.items],
  )

  const whatsappText = useMemo(
    () =>
      formatShoppingListForWhatsApp(shoppingList, {
        includeChecked: includeCheckedInWhatsApp,
        aisleOrder,
      }),
    [shoppingList, includeCheckedInWhatsApp, aisleOrder],
  )

  const handleShareWhatsApp = async () => {
    const result = await shareShoppingListViaWhatsApp(whatsappText)
    if (result === 'opened_url') {
      onToast('WhatsApp-Teilen geöffnet.', 'info')
    }
  }

  const handleCopyWhatsApp = async () => {
    const ok = await copyTextToClipboard(whatsappText)
    if (ok) {
      onToast('Einkaufsliste für WhatsApp kopiert!', 'success')
    } else {
      onToast('Kopieren fehlgeschlagen – bitte Vorschau manuell markieren.', 'warning')
    }
  }

  const handleToggleWakeLock = async () => {
    const active = await wakeLock.toggle()
    if (active) {
      onToast('Bildschirm bleibt beim Einkaufen wach.', 'success')
    } else if (wakeLock.error) {
      onToast(wakeLock.error, 'warning')
    } else {
      onToast('Bildschirm-Wachhalten deaktiviert.', 'info')
    }
  }

  const handleQuickAdd = (e: FormEvent) => {
    e.preventDefault()
    const trimmed = quickName.trim()
    if (!trimmed) return

    const item: ShoppingItem = {
      id: createId('man_shop'),
      name: trimmed,
      normalizedKey: normalizeKey(trimmed),
      amount: 1,
      unit: 'Stück',
      displayQuantity: quickQty.trim() || '1x',
      packagesToBuy: 1,
      category: quickCategory,
      market: quickMarket,
      estimatedPrice: 0,
      regularPrice: 0,
      isOffer: false,
      offerSavings: 0,
      checked: false,
      source: 'manual',
    }
    onAddManualItem(item)
    setQuickName('')
    setQuickQty('')
    onToast(`„${trimmed}“ zur Einkaufsliste hinzugefügt.`, 'success')
  }

  return (
    <div className="animate-fade-in space-y-4">
      {/* WhatsApp-Export & Wake-Lock Kopfbereich */}
      <div className="space-y-2.5 rounded-2xl border border-stone-200/90 bg-white p-3.5 shadow-2xs dark:border-stone-800 dark:bg-[#1a1f1c]">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-sm font-bold text-stone-900 dark:text-stone-100">
              {openItems.length} offene {openItems.length === 1 ? 'Artikel' : 'Artikel'}
              {shoppingList.daysCount > 0 ? ` · ${shoppingList.daysCount} Tage` : ''}
            </p>
            <p className="text-xs text-stone-500 tabular-nums dark:text-stone-400">
              {openTotalPrice > 0 ? `ca. ${formatEuro(openTotalPrice)} offen` : 'Manuelle Artikel'}
              {totalSavings > 0 ? ` · Spart ${formatEuro(totalSavings)}` : ''}
            </p>
          </div>

          <button
            id="btn-toggle-wakelock"
            type="button"
            onClick={() => void handleToggleWakeLock()}
            className={`flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition-all active:scale-95 ${
              wakeLock.isActive
                ? 'border-emerald-600 bg-emerald-600 text-white'
                : 'border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100 dark:border-stone-700 dark:bg-stone-900/60 dark:text-stone-200'
            }`}
          >
            <Smartphone className="h-4 w-4" />
            <span>{wakeLock.isActive ? 'Wach aktiv' : 'Wach halten'}</span>
          </button>
        </div>

        {(isValidIsoDate(shoppingList.shoppingDate) ||
          (shoppingList.cookingDates && shoppingList.cookingDates.length > 0)) && (
          <div
            id="shopping-list-dates"
            className="flex items-start gap-2 rounded-xl bg-emerald-50/70 px-3 py-2 text-xs text-emerald-950 dark:bg-emerald-950/40 dark:text-emerald-200"
          >
            <CalendarDays className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700 dark:text-emerald-400" />
            <p className="leading-snug tabular-nums">
              {isValidIsoDate(shoppingList.shoppingDate) && (
                <span className="font-bold">
                  Einkauf: {formatWeekdayDate(shoppingList.shoppingDate, true)}
                </span>
              )}
              {isValidIsoDate(shoppingList.shoppingDate) &&
                shoppingList.cookingDates &&
                shoppingList.cookingDates.length > 0 && <span> · </span>}
              {shoppingList.cookingDates && shoppingList.cookingDates.length > 0 && (
                <span>
                  Kochen:{' '}
                  {shoppingList.cookingDates
                    .filter((d) => isValidIsoDate(d))
                    .map((d) => formatWeekdayDate(d, false))
                    .join(', ')}
                </span>
              )}
            </p>
          </div>
        )}

        {/* Prominente WhatsApp-Buttons */}
        <div className="grid grid-cols-2 gap-2">
          <button
            id="btn-whatsapp-share"
            type="button"
            disabled={shoppingList.items.length === 0}
            onClick={() => void handleShareWhatsApp()}
            className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl bg-[#1f8a4c] px-3 text-xs font-bold text-white shadow-xs transition-all hover:bg-[#18733e] active:scale-[0.98] disabled:opacity-45"
          >
            <Share2 className="h-4 w-4 shrink-0" />
            <span>Über WhatsApp teilen</span>
          </button>

          <button
            id="btn-whatsapp-copy"
            type="button"
            disabled={shoppingList.items.length === 0}
            onClick={() => void handleCopyWhatsApp()}
            className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-emerald-700/30 bg-emerald-50 px-3 text-xs font-bold text-emerald-900 transition-all hover:bg-emerald-100 active:scale-[0.98] disabled:opacity-45 dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-200"
          >
            <Copy className="h-4 w-4 shrink-0" />
            <span>Für WhatsApp kopieren</span>
          </button>
        </div>

        {/* Optionen für WhatsApp-Export */}
        <div className="flex items-center justify-between gap-2 pt-0.5 text-xs">
          <label className="flex min-h-[36px] cursor-pointer items-center gap-2 text-stone-600 dark:text-stone-300">
            <input
              type="checkbox"
              checked={includeCheckedInWhatsApp}
              onChange={(e) => setIncludeCheckedInWhatsApp(e.target.checked)}
              className="h-4 w-4 rounded accent-emerald-700"
            />
            <span>Auch abgehakte einschließen</span>
          </label>

          {shoppingList.items.length > 0 && (
            <button
              type="button"
              onClick={() => setShowWhatsAppPreview((v) => !v)}
              className="inline-flex min-h-[36px] items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400"
            >
              <Eye className="h-3.5 w-3.5" />
              <span>{showWhatsAppPreview ? 'Ausblenden' : 'Vorschau'}</span>
            </button>
          )}
        </div>

        {showWhatsAppPreview && shoppingList.items.length > 0 && (
          <pre className="max-h-56 overflow-auto whitespace-pre-wrap rounded-xl border border-stone-200 bg-stone-50 p-3 font-sans text-xs leading-relaxed text-stone-800 dark:border-stone-800 dark:bg-stone-900 dark:text-stone-200">
            {whatsappText}
          </pre>
        )}
      </div>

      {/* Quick-Add für manuelle Artikel */}
      <form
        onSubmit={handleQuickAdd}
        className="space-y-2 rounded-2xl border border-stone-200/90 bg-white p-3 shadow-2xs dark:border-stone-800 dark:bg-[#1a1f1c]"
      >
        <div className="flex gap-2">
          <input
            id="input-quick-add"
            type="text"
            placeholder="Schnell hinzufügen (z. B. Hafermilch)..."
            value={quickName}
            onChange={(e) => setQuickName(e.target.value)}
            onFocus={() => setShowQuickOptions(true)}
            className="min-h-[44px] flex-1 rounded-xl border border-stone-200 bg-stone-50 px-3 text-sm text-stone-900 placeholder:text-stone-400 focus:border-emerald-600 focus:bg-white focus:outline-none dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
          />
          <button
            id="btn-quick-add"
            type="submit"
            disabled={!quickName.trim()}
            aria-label="Artikel hinzufügen"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-700 text-white transition-all hover:bg-emerald-800 active:scale-95 disabled:opacity-40 dark:bg-emerald-600"
          >
            <Plus className="h-5 w-5" />
          </button>
        </div>

        {showQuickOptions && (
          <div className="grid grid-cols-3 gap-1.5 pt-0.5">
            <input
              type="text"
              placeholder="Menge (1 L)"
              value={quickQty}
              onChange={(e) => setQuickQty(e.target.value)}
              className="min-h-[40px] rounded-xl border border-stone-200 bg-stone-50 px-2.5 text-xs text-stone-900 focus:border-emerald-600 focus:outline-none dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
            />
            <select
              value={quickMarket}
              onChange={(e) => setQuickMarket(e.target.value as ShoppingSupermarketGroup)}
              className="min-h-[40px] rounded-xl border border-stone-200 bg-stone-50 px-2 text-xs font-medium text-stone-800 focus:border-emerald-600 focus:outline-none dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
            >
              <option value="aldi_sued">Aldi Süd</option>
              <option value="lidl">Lidl</option>
              <option value="kaufland">Kaufland</option>
              <option value="netto">Netto</option>
              <option value="other">Sonstiges</option>
            </select>
            <select
              value={quickCategory}
              onChange={(e) => setQuickCategory(e.target.value as AisleCategoryId)}
              className="min-h-[40px] rounded-xl border border-stone-200 bg-stone-50 px-2 text-xs font-medium text-stone-800 focus:border-emerald-600 focus:outline-none dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
            >
              {aisleOrder.map((catId) => (
                <option key={catId} value={catId}>
                  {AISLE_CATEGORIES[catId].emoji} {AISLE_CATEGORIES[catId].shortLabel}
                </option>
              ))}
            </select>
          </div>
        )}
      </form>

      {/* Leerer Zustand */}
      {shoppingList.items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-stone-300 bg-white px-5 py-10 text-center dark:border-stone-700 dark:bg-[#1a1f1c]">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
            <ShoppingBag className="h-6 w-6" />
          </div>
          <h2 className="text-base font-bold text-stone-900 dark:text-stone-100">
            Deine Einkaufsliste ist noch leer
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-stone-500 dark:text-stone-400">
            Erstelle im Planer deinen nächsten Essensplan oder füge oben direkt einzelne Artikel hinzu.
          </p>
          <button
            type="button"
            onClick={onGoToPlanner}
            className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-emerald-700 px-4 text-sm font-bold text-white hover:bg-emerald-800 active:scale-95"
          >
            Zum Essensplaner
          </button>
        </div>
      ) : (
        <>
          {/* Offene Artikel nach Markt & Laufweg */}
          {groupedOpen.length === 0 && checkedItems.length > 0 && (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 text-center dark:border-emerald-800 dark:bg-emerald-950/40">
              <p className="text-sm font-bold text-emerald-900 dark:text-emerald-200">
                Alles erledigt! 🎉
              </p>
              <p className="mt-0.5 text-xs text-emerald-700 dark:text-emerald-300">
                Alle {checkedItems.length} Artikel sind abgehakt.
              </p>
            </div>
          )}

          <div className="space-y-4">
            {groupedOpen.map(({ market, categories }) => {
              const marketMeta = market !== 'other' ? SUPERMARKETS[market] : null
              const marketCount = categories.reduce((sum, c) => sum + c.items.length, 0)
              const marketSubtotal = categories.reduce(
                (sum, c) => sum + c.items.reduce((s, i) => s + i.estimatedPrice, 0),
                0,
              )

              return (
                <section
                  key={market}
                  className="overflow-hidden rounded-2xl border border-stone-200/90 bg-white shadow-2xs dark:border-stone-800 dark:bg-[#1a1f1c]"
                >
                  <div className="flex items-center justify-between border-b border-stone-200/80 bg-stone-50/90 px-3.5 py-2.5 dark:border-stone-800 dark:bg-stone-900/60">
                    <div className="flex items-center gap-2">
                      <span
                        className={`inline-block h-2.5 w-2.5 rounded-full ${
                          marketMeta ? marketMeta.accentBg : 'bg-stone-400'
                        }`}
                      />
                      <h2 className="text-xs font-extrabold tracking-wider text-stone-900 dark:text-stone-100">
                        {SHOPPING_GROUP_LABELS[market]}
                      </h2>
                      <span className="rounded-full bg-stone-200/80 px-2 py-0.5 text-[10px] font-bold text-stone-700 tabular-nums dark:bg-stone-800 dark:text-stone-300">
                        {marketCount}
                      </span>
                    </div>
                    {marketSubtotal > 0 && (
                      <span className="text-xs font-bold text-stone-600 tabular-nums dark:text-stone-300">
                        ca. {formatEuro(marketSubtotal)}
                      </span>
                    )}
                  </div>

                  <div className="divide-y divide-stone-100 dark:divide-stone-800/80">
                    {categories.map(({ category, items }) => {
                      const catMeta = AISLE_CATEGORIES[category]
                      return (
                        <div key={category} className="px-3 py-2.5">
                          <h3 className="mb-1.5 flex items-center gap-1.5 px-1 text-[11px] font-bold uppercase tracking-wide text-stone-500 dark:text-stone-400">
                            <span>{catMeta.emoji}</span>
                            <span>{catMeta.label}</span>
                          </h3>

                          <div className="space-y-1">
                            {items.map((item) => (
                              <div
                                key={item.id}
                                className="flex items-center gap-2 rounded-xl px-1 py-1 transition-colors hover:bg-stone-50 dark:hover:bg-stone-900/40"
                              >
                                <button
                                  id={`check-item-${item.id}`}
                                  type="button"
                                  onClick={() => onToggleItem(item.id)}
                                  aria-label={`${item.name} abhaken`}
                                  className="flex min-h-[44px] flex-1 items-center gap-3 text-left active:scale-[0.99]"
                                >
                                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border-2 border-stone-300 bg-white transition-colors dark:border-stone-600 dark:bg-stone-900" />
                                  <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-baseline gap-1.5">
                                      <span className="text-sm font-bold text-stone-900 tabular-nums dark:text-stone-100">
                                        {item.displayQuantity}
                                      </span>
                                      <span className="text-sm font-semibold text-stone-800 dark:text-stone-200">
                                        {item.name}
                                      </span>
                                      {item.source === 'radar' && (
                                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900 dark:bg-amber-950 dark:text-amber-300">
                                          Radar
                                        </span>
                                      )}
                                    </div>

                                    {(item.isOffer || item.packageInfo || item.deductedLeftoverNote) && (
                                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]">
                                        {item.isOffer && (
                                          <span className="inline-flex items-center gap-0.5 font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
                                            <Tag className="h-3 w-3" />
                                            Angebot {formatEuro(item.estimatedPrice)}
                                          </span>
                                        )}
                                        {item.packageInfo && (
                                          <span className="text-stone-500 dark:text-stone-400">
                                            {item.packageInfo}
                                          </span>
                                        )}
                                        {item.deductedLeftoverNote && (
                                          <span className="font-medium text-amber-700 dark:text-amber-400">
                                            {item.deductedLeftoverNote}
                                          </span>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => onDeleteItem(item.id)}
                                  aria-label={`${item.name} entfernen`}
                                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-stone-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60 dark:hover:text-rose-300"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </section>
              )
            })}
          </div>

          {/* Eingeklappter Bereich: Abgehakte Artikel */}
          {checkedItems.length > 0 && (
            <section className="rounded-2xl border border-stone-200/80 bg-white/80 dark:border-stone-800 dark:bg-[#1a1f1c]/80">
              <button
                id="btn-toggle-checked-items"
                type="button"
                onClick={() => setShowCheckedSection((v) => !v)}
                className="flex min-h-[48px] w-full items-center justify-between px-4 py-2 text-xs font-bold text-stone-600 dark:text-stone-300"
              >
                <span>Erledigt ({checkedItems.length})</span>
                {showCheckedSection ? (
                  <ChevronUp className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
              </button>

              {showCheckedSection && (
                <div className="border-t border-stone-200/70 px-3 py-2 dark:border-stone-800">
                  <div className="space-y-1">
                    {checkedItems.map((item) => (
                      <div key={item.id} className="flex items-center gap-2 py-1">
                        <button
                          type="button"
                          onClick={() => onToggleItem(item.id)}
                          className="flex min-h-[44px] flex-1 items-center gap-3 text-left opacity-65"
                        >
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white">
                            <Check className="h-4 w-4" strokeWidth={2.75} />
                          </span>
                          <span className="text-sm text-stone-600 line-through dark:text-stone-400">
                            {item.displayQuantity} {item.name}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteItem(item.id)}
                          aria-label={`${item.name} löschen`}
                          className="flex h-10 w-10 items-center justify-center rounded-lg text-stone-400 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={onClearChecked}
                    className="mt-2 min-h-[40px] w-full rounded-xl border border-stone-200 text-xs font-semibold text-stone-600 hover:bg-stone-100 dark:border-stone-700 dark:text-stone-300 dark:hover:bg-stone-800"
                  >
                    Alle erledigten entfernen
                  </button>
                </div>
              )}
            </section>
          )}
        </>
      )}
    </div>
  )
}
