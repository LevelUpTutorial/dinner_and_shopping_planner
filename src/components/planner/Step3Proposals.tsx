import {
  ArrowLeft,
  ArrowRight,
  BookmarkPlus,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  Loader2,
  PackageOpen,
  RefreshCw,
  ShoppingCart,
  Sparkles,
  Tag,
  ThumbsDown,
  ThumbsUp,
  Wand2,
} from 'lucide-react'
import { useState } from 'react'
import { SUPERMARKETS } from '../../constants/markets'
import type { PlannedDay, RatingValue, Recipe } from '../../types'
import { formatAmount, formatEuro, formatWeekdayDate } from '../../utils/dateAndFormat'

interface Step3ProposalsProps {
  plan: PlannedDay[]
  recipes: Recipe[]
  savedRecipeIds: Set<string>
  servings: number
  shoppingDate: string
  isGeminiActive: boolean
  isRegeneratingAll: boolean
  generatingDayIndex: number | null
  pendingAlternativeByDay: Record<number, { recipeName: string; day: PlannedDay } | undefined>
  onToggleConfirmDay: (dayIndex: number) => void
  onConfirmAllDays: () => void
  onSwapDay: (dayIndex: number) => void
  onGenerateAiDay: (dayIndex: number, mode: 'variation' | 'discovery') => void
  onAcceptAlternative: (dayIndex: number) => void
  onDismissAlternative: (dayIndex: number) => void
  onRateRecipe: (dayIndex: number, recipeId: string, rating: RatingValue) => void
  onSaveToStaples: (recipeId: string) => void
  onRegenerateAll: () => void
  onBack: () => void
  onProceedToComparison: () => void
}

export function Step3Proposals({
  plan,
  recipes,
  savedRecipeIds,
  servings,
  shoppingDate,
  isGeminiActive,
  isRegeneratingAll,
  generatingDayIndex,
  pendingAlternativeByDay,
  onToggleConfirmDay,
  onConfirmAllDays,
  onSwapDay,
  onGenerateAiDay,
  onAcceptAlternative,
  onDismissAlternative,
  onRateRecipe,
  onSaveToStaples,
  onRegenerateAll,
  onBack,
  onProceedToComparison,
}: Step3ProposalsProps) {
  const [expandedScoreDay, setExpandedScoreDay] = useState<number | null>(null)
  const [openAiMenuDay, setOpenAiMenuDay] = useState<number | null>(null)

  const confirmedCount = plan.filter((d) => d.confirmed).length
  const allConfirmed = plan.length > 0 && confirmedCount === plan.length
  const totalEstimated = plan.reduce((sum, d) => sum + d.estimatedCost, 0)
  const totalSavings = plan.reduce((sum, d) => sum + d.estimatedSavings, 0)

  const servingsLabel = Number.isInteger(servings)
    ? `${servings} Pers.`
    : `${servings.toFixed(1).replace('.', ',')} Pers.`

  return (
    <section className="animate-fade-in space-y-3.5">
      {/* Fortschritts-Banner */}
      <div className="rounded-2xl border border-stone-200/90 bg-white p-3.5 shadow-2xs dark:border-stone-800 dark:bg-[#1a1f1c]">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-sm font-bold text-stone-900 dark:text-stone-100">
              {confirmedCount} von {plan.length} Tagen bestätigt
            </p>
            <p className="text-xs text-stone-500 tabular-nums dark:text-stone-400">
              Einkauf: {formatWeekdayDate(shoppingDate, true)} · {servingsLabel} · ca.{' '}
              {formatEuro(totalEstimated)}
              {totalSavings > 0 ? ` · Spart ca. ${formatEuro(totalSavings)}` : ''}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {!allConfirmed && (
              <button
                id="btn-confirm-all-days"
                type="button"
                disabled={isRegeneratingAll || generatingDayIndex !== null}
                onClick={onConfirmAllDays}
                className="min-h-[38px] rounded-xl bg-emerald-50 px-2.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100 active:scale-95 disabled:opacity-45 dark:bg-emerald-950/70 dark:text-emerald-300"
              >
                Alle bestätigen
              </button>
            )}
            <button
              type="button"
              disabled={isRegeneratingAll || generatingDayIndex !== null}
              onClick={onRegenerateAll}
              title="Kompletten Plan neu erstellen"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-stone-200 text-stone-600 hover:bg-stone-100 active:scale-95 disabled:opacity-45 dark:border-stone-700 dark:text-stone-300 dark:hover:bg-stone-800"
            >
              {isRegeneratingAll ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-stone-100 dark:bg-stone-800">
          <div
            className="h-full rounded-full bg-emerald-600 transition-all duration-300 dark:bg-emerald-500"
            style={{ width: `${plan.length > 0 ? (confirmedCount / plan.length) * 100 : 0}%` }}
          />
        </div>
      </div>

      {/* Tages-Karten */}
      <div className="space-y-3">
        {plan.map((day) => {
          const recipe = recipes.find((r) => r.id === day.recipeId)
          if (!recipe) return null

          const formattedDayDate = day.date
            ? formatWeekdayDate(day.date, true)
            : `Tag ${day.dayIndex + 1}`
          const isSpecial = recipe.kind === 'variation' || recipe.kind === 'discovery'
          const isSavedStaple = recipe.kind === 'staple' && savedRecipeIds.has(recipe.id)
          const showSaveToStapleBar =
            !isSavedStaple && (recipe.aiGenerated || (isSpecial && recipe.rating === 'up'))
          const showScore = expandedScoreDay === day.dayIndex
          const pendingAlt = pendingAlternativeByDay[day.dayIndex]
          const isGeneratingThisDay = generatingDayIndex === day.dayIndex
          const showAiMenu = openAiMenuDay === day.dayIndex

          return (
            <article
              key={`${day.dayIndex}-${day.recipeId}`}
              className={`relative rounded-2xl border p-3.5 transition-all ${
                day.confirmed
                  ? 'border-emerald-400/80 bg-emerald-50/45 shadow-2xs dark:border-emerald-700/80 dark:bg-emerald-950/20'
                  : 'border-stone-200/90 bg-white shadow-2xs dark:border-stone-800 dark:bg-[#1a1f1c]'
              }`}
            >
              {/* Lade-Banner bei einzelner KI-Generierung */}
              {isGeneratingThisDay && (
                <div className="mb-2.5 flex items-center gap-2 rounded-xl bg-sky-50 px-3 py-2 text-xs font-semibold text-sky-900 dark:bg-sky-950/60 dark:text-sky-200">
                  <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                  <span>Gemini erstellt einen neuen Vorschlag für {formattedDayDate}…</span>
                </div>
              )}

              {/* Kopfzeile */}
              <div className="flex items-start justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`rounded-lg px-2 py-0.5 text-[11px] font-bold tracking-wide tabular-nums ${
                      day.confirmed
                        ? 'bg-emerald-700 text-white dark:bg-emerald-600'
                        : 'bg-stone-100 text-stone-800 dark:bg-stone-800 dark:text-stone-200'
                    }`}
                  >
                    {formattedDayDate}
                  </span>

                  <span className="inline-flex items-center gap-1 text-xs font-medium text-stone-500 dark:text-stone-400">
                    <Clock className="h-3.5 w-3.5" />
                    {recipe.prepTimeMin} Min
                  </span>

                  {recipe.kind === 'variation' && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2 py-0.5 text-[11px] font-semibold text-sky-800 dark:bg-sky-950/80 dark:text-sky-300">
                      <Sparkles className="h-3 w-3" />
                      Ähnliche Variante
                    </span>
                  )}

                  {recipe.kind === 'discovery' && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900 dark:bg-amber-950/80 dark:text-amber-300">
                      <Compass className="h-3 w-3" />
                      Neu zum Entdecken
                    </span>
                  )}

                  {recipe.aiGenerated && (
                    <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                      <Wand2 className="h-2.5 w-2.5" />
                      Gemini KI
                    </span>
                  )}
                </div>

                <div className="shrink-0 text-right tabular-nums">
                  <p className="whitespace-nowrap text-sm font-extrabold text-stone-900 dark:text-stone-100">
                    ca. {formatEuro(day.estimatedCost)}
                  </p>
                  {day.estimatedSavings > 0 && (
                    <p className="whitespace-nowrap text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                      -{formatEuro(day.estimatedSavings)} Angebot
                    </p>
                  )}
                </div>
              </div>

              {/* Titel & Beschreibung */}
              <div className="mt-2">
                <h3 className="text-[16px] font-bold leading-snug text-stone-900 dark:text-stone-100">
                  {recipe.name}
                </h3>
                {recipe.variantNote && (
                  <p className="mt-0.5 text-[11px] font-medium text-sky-700 dark:text-sky-300">
                    {recipe.variantNote}
                  </p>
                )}
                <p className="mt-1 text-xs leading-relaxed text-stone-600 dark:text-stone-400">
                  {recipe.description}
                </p>
                {recipe.aiReason && (
                  <p className="mt-1.5 rounded-xl bg-sky-50/80 px-2.5 py-1.5 text-[11px] font-medium text-sky-900 dark:bg-sky-950/40 dark:text-sky-200">
                    ✨ {recipe.aiReason}
                  </p>
                )}
              </div>

              {/* Tags */}
              <div className="mt-2.5 flex flex-wrap gap-1">
                {recipe.tags.slice(0, 5).map((tag) => (
                  <span
                    key={tag}
                    className="rounded-md bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-stone-600 dark:bg-stone-800/90 dark:text-stone-300"
                  >
                    {tag}
                  </span>
                ))}
              </div>

              {/* Konkrete Angebots-, Reste- und Synergie-Badges */}
              {(day.matchedOffers.length > 0 ||
                day.matchedLeftovers.length > 0 ||
                day.synergyNotes.length > 0) && (
                <div className="mt-2.5 space-y-1.5">
                  {day.matchedLeftovers.map((left) => (
                    <div
                      key={left.leftoverId}
                      className="flex items-center gap-1.5 rounded-xl bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-900 dark:bg-amber-950/50 dark:text-amber-200"
                    >
                      <PackageOpen className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        Nutzt offenen {left.leftoverName} ({formatAmount(left.usedAmount, left.unit)})
                      </span>
                    </div>
                  ))}

                  {day.matchedOffers.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {day.matchedOffers.slice(0, 3).map((offer, idx) => (
                        <span
                          key={`${offer.offerTitle}-${idx}`}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold tabular-nums ${SUPERMARKETS[offer.market].badgeClass}`}
                        >
                          <Tag className="h-3 w-3 shrink-0" />
                          {offer.ingredientName} bei {SUPERMARKETS[offer.market].shortName} (
                          {formatEuro(offer.offerPrice)})
                        </span>
                      ))}
                      {day.matchedOffers.length > 3 && (
                        <span className="inline-flex items-center rounded-lg bg-stone-100 px-2 py-1 text-[11px] font-semibold text-stone-600 dark:bg-stone-800 dark:text-stone-300">
                          +{day.matchedOffers.length - 3} weitere Angebote
                        </span>
                      )}
                    </div>
                  )}

                  {day.synergyNotes.map((note, idx) => (
                    <p
                      key={idx}
                      className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400"
                    >
                      ♻️ {note}
                    </p>
                  ))}
                </div>
              )}

              {/* Score Transparenz & optionaler KI-Ideen-Trigger */}
              <div className="mt-2.5 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setExpandedScoreDay(showScore ? null : day.dayIndex)}
                  className="flex items-center gap-1 text-[11px] font-semibold text-stone-500 hover:text-stone-700 dark:text-stone-400 dark:hover:text-stone-200"
                >
                  <span>Score {day.score.total} Pkt</span>
                  {showScore ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                </button>

                {isGeminiActive && (
                  <button
                    type="button"
                    disabled={generatingDayIndex !== null}
                    onClick={() =>
                      setOpenAiMenuDay(showAiMenu ? null : day.dayIndex)
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-sky-50 px-2 py-1 text-[11px] font-bold text-sky-800 hover:bg-sky-100 disabled:opacity-45 dark:bg-sky-950/60 dark:text-sky-300"
                  >
                    <Wand2 className="h-3 w-3" />
                    <span>KI-Idee</span>
                  </button>
                )}
              </div>

              {showAiMenu && isGeminiActive && (
                <div className="mt-2 grid grid-cols-2 gap-1.5 rounded-xl border border-sky-200 bg-sky-50/60 p-2 dark:border-sky-800/80 dark:bg-sky-950/35">
                  <button
                    type="button"
                    disabled={generatingDayIndex !== null}
                    onClick={() => {
                      setOpenAiMenuDay(null)
                      onGenerateAiDay(day.dayIndex, 'variation')
                    }}
                    className="flex min-h-[40px] items-center justify-center gap-1 rounded-lg bg-white px-2 text-xs font-bold text-sky-900 shadow-2xs hover:bg-sky-100 dark:bg-stone-900 dark:text-sky-200"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Ähnliche Variante
                  </button>
                  <button
                    type="button"
                    disabled={generatingDayIndex !== null}
                    onClick={() => {
                      setOpenAiMenuDay(null)
                      onGenerateAiDay(day.dayIndex, 'discovery')
                    }}
                    className="flex min-h-[40px] items-center justify-center gap-1 rounded-lg bg-white px-2 text-xs font-bold text-amber-900 shadow-2xs hover:bg-amber-50 dark:bg-stone-900 dark:text-amber-200"
                  >
                    <Compass className="h-3.5 w-3.5" />
                    Neu entdecken
                  </button>
                </div>
              )}

              {showScore && (
                <div className="mt-1.5 grid grid-cols-3 gap-1.5 rounded-xl bg-stone-50 p-2 text-[11px] tabular-nums text-stone-600 dark:bg-stone-900/70 dark:text-stone-300">
                  <span>Basis: +{day.score.base}</span>
                  <span>Angebote: +{day.score.offerBonus}</span>
                  <span>Reste: +{day.score.leftoverBonus}</span>
                  <span>
                    Präferenz:{' '}
                    {day.score.preferenceScore >= 0
                      ? `+${day.score.preferenceScore}`
                      : day.score.preferenceScore}
                  </span>
                  <span>Synergie: +{day.score.synergyBonus}</span>
                  <span>Rotation: -{day.score.rotationPenalty}</span>
                </div>
              )}

              {/* 1-Tap: Zu Stammgerichten speichern (immer sichtbar bei KI-Entwürfen oder bei Daumen hoch auf Neu/Variante) */}
              {showSaveToStapleBar && (
                <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/80 px-3 py-2 dark:border-emerald-800 dark:bg-emerald-950/50">
                  <span className="text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                    {recipe.aiGenerated ? 'KI-Gericht behalten?' : 'Gefällt dir dieses Gericht?'}
                  </span>
                  <button
                    id={`btn-save-staple-${day.dayIndex}`}
                    type="button"
                    onClick={() => onSaveToStaples(recipe.id)}
                    className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-lg bg-emerald-700 px-2.5 text-xs font-bold text-white hover:bg-emerald-800 active:scale-95"
                  >
                    <BookmarkPlus className="h-3.5 w-3.5" />
                    Zu Stammgerichten speichern
                  </button>
                </div>
              )}

              {/* Daumen runter auf Neu/Variante -> Direkte Alternative anbieten */}
              {pendingAlt && (
                <div className="mt-3 space-y-2 rounded-xl border border-amber-300 bg-amber-50/90 p-2.5 dark:border-amber-800 dark:bg-amber-950/50">
                  <p className="text-xs font-semibold text-amber-950 dark:text-amber-200">
                    Direkte Alternative verfügbar: <strong>{pendingAlt.recipeName}</strong>
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => onAcceptAlternative(day.dayIndex)}
                      className="min-h-[38px] flex-1 rounded-lg bg-amber-600 px-3 text-xs font-bold text-white hover:bg-amber-700 active:scale-95"
                    >
                      Alternative übernehmen
                    </button>
                    {isGeminiActive && (
                      <button
                        type="button"
                        disabled={generatingDayIndex !== null}
                        onClick={() => {
                          onDismissAlternative(day.dayIndex)
                          onGenerateAiDay(
                            day.dayIndex,
                            recipe.kind === 'variation' ? 'variation' : 'discovery',
                          )
                        }}
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-lg bg-sky-700 px-3 text-xs font-bold text-white hover:bg-sky-800 active:scale-95"
                      >
                        <Wand2 className="h-3.5 w-3.5" />
                        Neue KI-Idee
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onDismissAlternative(day.dayIndex)}
                      className="min-h-[38px] rounded-lg border border-amber-300 px-3 text-xs font-semibold text-amber-900 dark:border-amber-700 dark:text-amber-200"
                    >
                      Behalten
                    </button>
                  </div>
                </div>
              )}

              {/* Aktionsleiste (alle Buttons >= 44px) */}
              <div className="mt-3 flex items-center gap-1.5 border-t border-stone-200/70 pt-3 dark:border-stone-800">
                <button
                  id={`btn-confirm-day-${day.dayIndex}`}
                  type="button"
                  disabled={isGeneratingThisDay}
                  onClick={() => onToggleConfirmDay(day.dayIndex)}
                  className={`flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-bold transition-all active:scale-95 ${
                    day.confirmed
                      ? 'bg-emerald-700 text-white hover:bg-emerald-800 dark:bg-emerald-600'
                      : 'border border-emerald-700/40 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                  }`}
                >
                  <Check className="h-4 w-4" strokeWidth={2.5} />
                  <span>{day.confirmed ? 'Bestätigt' : 'Bestätigen'}</span>
                </button>

                <button
                  id={`btn-swap-day-${day.dayIndex}`}
                  type="button"
                  disabled={isGeneratingThisDay}
                  onClick={() => onSwapDay(day.dayIndex)}
                  className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-stone-50 px-3 text-xs font-semibold text-stone-700 transition-colors hover:bg-stone-100 active:scale-95 disabled:opacity-45 dark:border-stone-700 dark:bg-stone-900/60 dark:text-stone-200 dark:hover:bg-stone-800"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Neu</span>
                </button>

                <button
                  id={`btn-thumb-up-${day.dayIndex}`}
                  type="button"
                  disabled={isGeneratingThisDay}
                  onClick={() => onRateRecipe(day.dayIndex, recipe.id, 'up')}
                  aria-label="Daumen hoch"
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-all active:scale-95 ${
                    recipe.rating === 'up'
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-stone-200 bg-white text-stone-500 hover:border-emerald-400 hover:text-emerald-700 dark:border-stone-700 dark:bg-stone-900/50 dark:text-stone-400'
                  }`}
                >
                  <ThumbsUp className="h-4 w-4" />
                </button>

                <button
                  id={`btn-thumb-down-${day.dayIndex}`}
                  type="button"
                  disabled={isGeneratingThisDay}
                  onClick={() => onRateRecipe(day.dayIndex, recipe.id, 'down')}
                  aria-label="Daumen runter"
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-all active:scale-95 ${
                    recipe.rating === 'down'
                      ? 'border-rose-600 bg-rose-600 text-white'
                      : 'border-stone-200 bg-white text-stone-500 hover:border-rose-400 hover:text-rose-600 dark:border-stone-700 dark:bg-stone-900/50 dark:text-stone-400'
                  }`}
                >
                  <ThumbsDown className="h-4 w-4" />
                </button>
              </div>
            </article>
          )
        })}
      </div>

      {/* Footer CTA */}
      <div className="space-y-2 pt-1">
        {!allConfirmed && (
          <p className="text-center text-xs font-medium text-stone-500 dark:text-stone-400">
            Bitte bestätige noch {plan.length - confirmedCount}{' '}
            {plan.length - confirmedCount === 1 ? 'Tag' : 'Tage'}, um die Einkaufsliste zu erstellen.
          </p>
        )}

        <div className="flex gap-2.5">
          <button
            type="button"
            onClick={onBack}
            className="flex min-h-[50px] items-center justify-center gap-1.5 rounded-2xl border border-stone-300 bg-white px-4 text-sm font-semibold text-stone-700 hover:bg-stone-50 active:scale-95 dark:border-stone-700 dark:bg-[#1a1f1c] dark:text-stone-200"
          >
            <ArrowLeft className="h-4 w-4" />
            Setup
          </button>

          <button
            id="btn-proceed-shopping"
            type="button"
            disabled={!allConfirmed || generatingDayIndex !== null}
            onClick={onProceedToComparison}
            className={`flex min-h-[50px] flex-1 items-center justify-center gap-2 rounded-2xl px-4 text-[15px] font-bold transition-all ${
              allConfirmed && generatingDayIndex === null
                ? 'bg-emerald-700 text-white shadow-sm hover:bg-emerald-800 active:scale-[0.99] dark:bg-emerald-600 dark:hover:bg-emerald-500'
                : 'cursor-not-allowed bg-stone-200 text-stone-400 dark:bg-stone-800 dark:text-stone-500'
            }`}
          >
            <ShoppingCart className="h-4.5 w-4.5" />
            <span>Einkaufsliste erstellen</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </section>
  )
}
