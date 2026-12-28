import {
  ArrowLeft,
  Check,
  ChevronRight,
  PackageOpen,
  Plus,
  Radar,
  Sparkles,
  Store,
} from 'lucide-react'
import { SUPERMARKETS } from '../../constants/markets'
import type { MarketComparisonOption, RadarMatch } from '../../types'
import { formatAmount, formatEuro, formatWeekdayDate } from '../../utils/dateAndFormat'

interface Step4ComparisonProps {
  aldiOnly: MarketComparisonOption
  lidlOnly: MarketComparisonOption
  combined: MarketComparisonOption
  savingsVsAldi: number
  savingsVsLidl: number
  shoppingDate: string
  cookingDates: string[]
  radarMatches: RadarMatch[]
  selectedRadarOfferIds: string[]
  onToggleRadarOffer: (offerId: string) => void
  onSelectStrategy: (option: MarketComparisonOption) => void
  onBack: () => void
}

export function Step4Comparison({
  aldiOnly,
  lidlOnly,
  combined,
  savingsVsAldi,
  savingsVsLidl,
  shoppingDate,
  cookingDates,
  radarMatches,
  selectedRadarOfferIds,
  onToggleRadarOffer,
  onSelectStrategy,
  onBack,
}: Step4ComparisonProps) {
  const secondaryRadarMatches = radarMatches.filter(
    (m) => m.offer.market === 'kaufland' || m.offer.market === 'netto',
  )
  const displayRadarMatches =
    secondaryRadarMatches.length > 0 ? secondaryRadarMatches : radarMatches.slice(0, 3)

  const renderSingleMarketCard = (
    option: MarketComparisonOption,
    accentDotClass: string,
    buttonId: string,
  ) => (
    <button
      id={buttonId}
      type="button"
      onClick={() => onSelectStrategy(option)}
      className="group flex w-full flex-col rounded-2xl border border-stone-200/90 bg-white p-4 text-left shadow-2xs transition-all hover:border-emerald-500 active:scale-[0.99] dark:border-stone-800 dark:bg-[#1a1f1c] dark:hover:border-emerald-500"
    >
      <div className="flex w-full items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className={`inline-block h-2.5 w-2.5 rounded-full ${accentDotClass}`} />
            <h3 className="text-[16px] font-bold text-stone-900 dark:text-stone-100">
              {option.label}
            </h3>
          </div>
          <p className="mt-0.5 text-xs text-stone-500 dark:text-stone-400">
            {option.items.length} Artikel · {option.offerHitCount} Angebots-Treffer
          </p>
        </div>

        <div className="shrink-0 text-right tabular-nums">
          <p className="whitespace-nowrap text-xl font-extrabold text-stone-900 dark:text-stone-100">
            {formatEuro(option.totalPrice)}
          </p>
          <p className="whitespace-nowrap text-xs font-semibold text-emerald-700 dark:text-emerald-400">
            Spart {formatEuro(option.totalSavings)}
          </p>
        </div>
      </div>

      <div className="mt-3 flex w-full items-center justify-between border-t border-stone-100 pt-2.5 text-xs font-semibold text-emerald-700 dark:border-stone-800 dark:text-emerald-400">
        <span>{option.subtitle}</span>
        <span className="inline-flex items-center gap-0.5 transition-transform group-hover:translate-x-0.5">
          Auswählen
          <ChevronRight className="h-4 w-4" />
        </span>
      </div>
    </button>
  )

  return (
    <section className="animate-fade-in space-y-4">
      <div className="rounded-2xl border border-stone-200/90 bg-white p-3.5 shadow-2xs dark:border-stone-800 dark:bg-[#1a1f1c]">
        <div className="flex items-center gap-2">
          <Store className="h-4.5 w-4.5 text-emerald-700 dark:text-emerald-400" />
          <h2 className="text-[15px] font-bold text-stone-900 dark:text-stone-100">
            Supermarkt-Preisvergleich
          </h2>
        </div>
        <p className="mt-1 text-xs font-semibold text-emerald-800 tabular-nums dark:text-emerald-300">
          Einkauf: {formatWeekdayDate(shoppingDate, true)}
          {cookingDates.length > 0
            ? ` · Kochen: ${cookingDates.map((d) => formatWeekdayDate(d, false)).join(', ')}`
            : ''}
        </p>
        <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">
          Tippe auf deine Wunsch-Variante, um die fertige Einkaufsliste zu erstellen und die Gerichte in der Historie zu speichern.
        </p>

        {/* Reste-Info */}
        {(combined.deductedLeftovers.length > 0 || combined.projectedLeftovers.length > 0) && (
          <div className="mt-2.5 space-y-1.5 border-t border-stone-100 pt-2.5 text-xs dark:border-stone-800">
            {combined.deductedLeftovers.length > 0 && (
              <div className="flex items-start gap-1.5 text-emerald-800 dark:text-emerald-300">
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  Bereits abgezogen:{' '}
                  {combined.deductedLeftovers
                    .map((d) => `${formatAmount(d.usedAmount, d.unit)} ${d.name}`)
                    .join(', ')}
                </span>
              </div>
            )}
            {combined.projectedLeftovers.length > 0 && (
              <div className="flex items-start gap-1.5 text-amber-800 dark:text-amber-300">
                <PackageOpen className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  Wird automatisch in „Reste“ vorgemerkt:{' '}
                  {combined.projectedLeftovers
                    .slice(0, 3)
                    .map((p) => `${formatAmount(p.amount, p.unit)} ${p.name}`)
                    .join(', ')}
                  {combined.projectedLeftovers.length > 3
                    ? ` (+${combined.projectedLeftovers.length - 3} weitere)`
                    : ''}
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Option 3: Kombiniert (prominent als Spar-Tipp) */}
      <button
        id="btn-select-combined"
        type="button"
        onClick={() => onSelectStrategy(combined)}
        className="group relative flex w-full flex-col rounded-2xl border-2 border-emerald-600 bg-emerald-50/55 p-4 text-left shadow-sm transition-all hover:bg-emerald-50 active:scale-[0.99] dark:border-emerald-500 dark:bg-emerald-950/35 dark:hover:bg-emerald-950/50"
      >
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-700 px-2.5 py-0.5 text-[11px] font-bold text-white dark:bg-emerald-500 dark:text-stone-950">
            <Sparkles className="h-3 w-3" />
            Günstigste Kombination
          </span>
          <span className="text-[11px] font-semibold text-emerald-800 tabular-nums dark:text-emerald-300">
            {combined.marketItemCounts.aldi_sued ?? 0}× Aldi Süd · {combined.marketItemCounts.lidl ?? 0}× Lidl
          </span>
        </div>

        <div className="flex w-full items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-[17px] font-extrabold text-stone-900 dark:text-stone-100">
              {combined.label}
            </h3>
            <p className="mt-0.5 text-xs text-stone-600 dark:text-stone-300">
              {combined.items.length} Artikel · {combined.offerHitCount} Angebots-Treffer
            </p>
          </div>

          <div className="shrink-0 text-right tabular-nums">
            <p className="whitespace-nowrap text-2xl font-extrabold text-emerald-800 dark:text-emerald-300">
              {formatEuro(combined.totalPrice)}
            </p>
            <p className="whitespace-nowrap text-xs font-bold text-emerald-700 dark:text-emerald-400">
              Spart {formatEuro(combined.totalSavings)}
            </p>
          </div>
        </div>

        {/* Deutliche Preisdifferenzen ggü. 1-Markt-Varianten */}
        <div className="mt-3 flex flex-wrap gap-1.5">
          <span className="rounded-lg bg-white/90 px-2.5 py-1 text-xs font-bold text-emerald-800 tabular-nums shadow-2xs dark:bg-stone-900/70 dark:text-emerald-300">
            Spart {formatEuro(savingsVsAldi)} ggü. nur Aldi Süd
          </span>
          <span className="rounded-lg bg-white/90 px-2.5 py-1 text-xs font-bold text-emerald-800 tabular-nums shadow-2xs dark:bg-stone-900/70 dark:text-emerald-300">
            Spart {formatEuro(savingsVsLidl)} ggü. nur Lidl
          </span>
        </div>

        <div className="mt-3 flex w-full items-center justify-between border-t border-emerald-200/80 pt-2.5 text-xs font-bold text-emerald-800 dark:border-emerald-800/70 dark:text-emerald-300">
          <span>Mit dieser Auswahl Einkaufsliste erstellen</span>
          <ChevronRight className="h-4.5 w-4.5 transition-transform group-hover:translate-x-0.5" />
        </div>
      </button>

      {/* Option 1 & 2: Einzelmärkte */}
      <div className="space-y-2.5">
        {renderSingleMarketCard(aldiOnly, SUPERMARKETS.aldi_sued.accentBg, 'btn-select-aldi')}
        {renderSingleMarketCard(lidlOnly, SUPERMARKETS.lidl.accentBg, 'btn-select-lidl')}
      </div>

      {/* Radar-Hinweis für Kaufland & Netto */}
      {displayRadarMatches.length > 0 && (
        <div className="space-y-2.5 rounded-2xl border border-amber-300/80 bg-amber-50/70 p-3.5 dark:border-amber-800/80 dark:bg-amber-950/30">
          <div className="flex items-center gap-2">
            <Radar className="h-4.5 w-4.5 text-amber-700 dark:text-amber-400" />
            <div>
              <h3 className="text-sm font-bold text-amber-950 dark:text-amber-100">
                Radar-Schnäppchen gefunden!
              </h3>
              <p className="text-xs text-amber-800/90 dark:text-amber-300">
                Optional direkt mit auf die Einkaufsliste setzen:
              </p>
            </div>
          </div>

          <div className="space-y-2">
            {displayRadarMatches.map((match) => {
              const selected = selectedRadarOfferIds.includes(match.offer.id)
              const marketMeta = SUPERMARKETS[match.offer.market]
              return (
                <button
                  key={match.offer.id}
                  id={`btn-radar-addon-${match.offer.id}`}
                  type="button"
                  onClick={() => onToggleRadarOffer(match.offer.id)}
                  className={`flex min-h-[52px] w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-all active:scale-[0.99] ${
                    selected
                      ? 'border-emerald-600 bg-emerald-50 dark:border-emerald-500 dark:bg-emerald-950/60'
                      : 'border-amber-200/90 bg-white dark:border-amber-900/70 dark:bg-[#1a1f1c]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${marketMeta.badgeClass}`}
                      >
                        {marketMeta.name}
                      </span>
                      <span className="truncate text-xs font-bold text-stone-900 dark:text-stone-100">
                        {match.offer.title}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-stone-600 tabular-nums dark:text-stone-400">
                      <strong className="text-emerald-700 dark:text-emerald-400">
                        {formatEuro(match.offer.price)}
                      </strong>{' '}
                      statt {formatEuro(match.offer.regularPrice)} · Spart{' '}
                      {formatEuro(match.savingsVsRegular)}
                    </p>
                  </div>

                  <span
                    className={`flex h-9 shrink-0 items-center gap-1 rounded-lg px-2.5 text-xs font-bold ${
                      selected
                        ? 'bg-emerald-700 text-white'
                        : 'bg-amber-100 text-amber-900 dark:bg-amber-900/60 dark:text-amber-200'
                    }`}
                  >
                    {selected ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        Dabei
                      </>
                    ) : (
                      <>
                        <Plus className="h-3.5 w-3.5" />
                        Dazu
                      </>
                    )}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={onBack}
        className="flex min-h-[48px] w-full items-center justify-center gap-1.5 rounded-2xl border border-stone-300 bg-white px-4 text-sm font-semibold text-stone-700 hover:bg-stone-50 active:scale-95 dark:border-stone-700 dark:bg-[#1a1f1c] dark:text-stone-200"
      >
        <ArrowLeft className="h-4 w-4" />
        Zurück zu den Tages-Vorschlägen
      </button>
    </section>
  )
}
