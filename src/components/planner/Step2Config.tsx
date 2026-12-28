import {
  AlertTriangle,
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Leaf,
  Loader2,
  Minus,
  PackageOpen,
  Plus,
  ShoppingBag,
  Sparkles,
  Tag,
  Upload,
  Users,
} from 'lucide-react'
import { useMemo } from 'react'
import { PRIMARY_MARKETS, QUICK_FILTER_TAGS, SUPERMARKETS } from '../../constants/markets'
import {
  getActiveFlyerSummariesForDate,
  getRotationStatus,
  resolveShoppingDate,
} from '../../services/scoring'
import type {
  LeftoverItem,
  MarketFlyerState,
  PlannerConfig,
  Recipe,
  SupermarketId,
} from '../../types'
import {
  addDaysIso,
  daysBetweenIso,
  formatDateRangeShort,
  formatDayMonth,
  formatWeekdayDate,
  getDefaultCookingDates,
  getDefaultShoppingDate,
  getGermanWeekdayShort,
  isValidIsoDate,
  sortUniqueIsoDates,
  toIsoDate,
} from '../../utils/dateAndFormat'

interface Step2ConfigProps {
  config: PlannerConfig
  flyers: Record<SupermarketId, MarketFlyerState>
  recipes: Recipe[]
  leftovers: LeftoverItem[]
  activeOfferCount: number
  isGeminiActive: boolean
  isGenerating: boolean
  onChangeConfig: (next: PlannerConfig) => void
  onBack: () => void
  onGeneratePlan: () => void
}

const CALENDAR_HORIZON_DAYS = 14

export function Step2Config({
  config,
  flyers,
  recipes,
  leftovers,
  activeOfferCount,
  isGeminiActive,
  isGenerating,
  onChangeConfig,
  onBack,
  onGeneratePlan,
}: Step2ConfigProps) {
  const todayIso = toIsoDate()
  const tomorrowIso = addDaysIso(todayIso, 1)

  const calendarDays = useMemo(
    () => Array.from({ length: CALENDAR_HORIZON_DAYS }, (_, idx) => addDaysIso(todayIso, idx)),
    [todayIso],
  )

  const selectedDates = useMemo(
    () => sortUniqueIsoDates(config.cookingDates ?? []),
    [config.cookingDates],
  )
  const selectedSet = useMemo(() => new Set(selectedDates), [selectedDates])

  const shoppingDate = resolveShoppingDate(config, todayIso)
  const recommendedShoppingDate = getDefaultShoppingDate(selectedDates, todayIso)

  const activeFlyerSummaries = useMemo(
    () => getActiveFlyerSummariesForDate(flyers, PRIMARY_MARKETS, shoppingDate),
    [flyers, shoppingDate],
  )

  const next4Preset = useMemo(() => getDefaultCookingDates(4, todayIso), [todayIso])
  const fromTomorrowPreset = useMemo(() => getDefaultCookingDates(4, tomorrowIso), [tomorrowIso])

  const matchesPreset = (preset: string[]) =>
    preset.length === selectedDates.length && preset.every((d, i) => selectedDates[i] === d)

  const applyCookingDates = (nextRawDates: string[]) => {
    const nextDates = sortUniqueIsoDates(nextRawDates)
    const prevDefaultShopping = getDefaultShoppingDate(selectedDates, todayIso)
    const nextDefaultShopping = getDefaultShoppingDate(nextDates, todayIso)

    // Einkaufstag automatisch mitführen, solange er dem Standard entspricht oder hinter dem ersten Kochtag läge
    const firstNextCook = nextDates[0]
    const shouldAutoUpdateShopping =
      !isValidIsoDate(config.shoppingDate) ||
      config.shoppingDate === prevDefaultShopping ||
      (firstNextCook && daysBetweenIso(config.shoppingDate, firstNextCook) < 0)

    onChangeConfig({
      ...config,
      days: nextDates.length,
      cookingDates: nextDates,
      shoppingDate: shouldAutoUpdateShopping ? nextDefaultShopping : config.shoppingDate,
    })
  }

  const handleToggleDate = (iso: string) => {
    if (selectedSet.has(iso)) {
      applyCookingDates(selectedDates.filter((d) => d !== iso))
    } else {
      applyCookingDates([...selectedDates, iso])
    }
  }

  const handleSelectPreset = (presetDates: string[]) => {
    const nextDefaultShopping = getDefaultShoppingDate(presetDates, todayIso)
    onChangeConfig({
      ...config,
      days: presetDates.length,
      cookingDates: presetDates,
      shoppingDate: nextDefaultShopping,
    })
  }

  const handleShoppingDateChange = (nextIso: string) => {
    if (!isValidIsoDate(nextIso)) return
    onChangeConfig({
      ...config,
      shoppingDate: nextIso,
    })
  }

  const toggleTag = (tag: string) => {
    const exists = config.selectedTags.includes(tag)
    onChangeConfig({
      ...config,
      selectedTags: exists
        ? config.selectedTags.filter((t) => t !== tag)
        : [...config.selectedTags, tag],
    })
  }

  // Rotations-Vorschau am ersten gewählten Kochtag (oder heute, falls keiner gewählt)
  const rotationPreviewDate = selectedDates[0] ?? todayIso

  const eligibleRecipes = recipes.filter((r) => {
    if (config.vegetarianOnly && !r.isVegetarian) return false
    if (getRotationStatus(r.lastCookedDate, rotationPreviewDate).status === 'locked') return false
    if (config.selectedTags.length > 0) {
      return config.selectedTags.every((t) =>
        t === '20 Min' ? r.prepTimeMin <= 20 || r.tags.includes('20 Min') : r.tags.includes(t),
      )
    }
    return true
  })

  const lockedCount = recipes.filter(
    (r) => getRotationStatus(r.lastCookedDate, rotationPreviewDate).status === 'locked',
  ).length

  const formatServings = (val: number) =>
    Number.isInteger(val) ? `${val}` : val.toFixed(1).replace('.', ',')

  return (
    <section className="animate-fade-in space-y-4">
      {/* Konkrete Kochtage + Einkaufstag */}
      <div className="space-y-3.5 rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs dark:border-stone-800 dark:bg-[#1a1f1c]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CalendarDays className="h-4.5 w-4.5 text-emerald-700 dark:text-emerald-400" />
            <h2 className="text-[15px] font-bold text-stone-900 dark:text-stone-100">
              An welchen Tagen kochen?
            </h2>
          </div>
          <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-800 tabular-nums dark:bg-emerald-950 dark:text-emerald-300">
            {selectedDates.length} {selectedDates.length === 1 ? 'Tag' : 'Tage'}
          </span>
        </div>

        {/* Schnell-Buttons */}
        <div className="flex flex-wrap gap-2">
          <button
            id="btn-preset-next-4"
            type="button"
            onClick={() => handleSelectPreset(next4Preset)}
            className={`min-h-[40px] rounded-xl border px-3 text-xs font-bold transition-all active:scale-95 ${
              matchesPreset(next4Preset)
                ? 'border-emerald-700 bg-emerald-700 text-white dark:border-emerald-500 dark:bg-emerald-600'
                : 'border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100 dark:border-stone-700 dark:bg-stone-900/60 dark:text-stone-200'
            }`}
          >
            Nächste 4 Tage
          </button>
          <button
            id="btn-preset-from-tomorrow"
            type="button"
            onClick={() => handleSelectPreset(fromTomorrowPreset)}
            className={`min-h-[40px] rounded-xl border px-3 text-xs font-bold transition-all active:scale-95 ${
              matchesPreset(fromTomorrowPreset)
                ? 'border-emerald-700 bg-emerald-700 text-white dark:border-emerald-500 dark:bg-emerald-600'
                : 'border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100 dark:border-stone-700 dark:bg-stone-900/60 dark:text-stone-200'
            }`}
          >
            Ab morgen
          </button>
        </div>

        {/* Tippbare Tages-Chips für die nächsten 14 Tage */}
        <div className="grid grid-cols-4 gap-1.5">
          {calendarDays.map((iso) => {
            const active = selectedSet.has(iso)
            const weekday = getGermanWeekdayShort(iso)
            const dayMonth = formatDayMonth(iso)
            const isToday = iso === todayIso
            return (
              <button
                key={iso}
                id={`btn-cook-date-${iso}`}
                type="button"
                aria-pressed={active}
                onClick={() => handleToggleDate(iso)}
                className={`flex min-h-[50px] flex-col items-center justify-center rounded-xl border px-1 py-1.5 transition-all active:scale-95 ${
                  active
                    ? 'border-emerald-700 bg-emerald-700 text-white shadow-xs dark:border-emerald-500 dark:bg-emerald-600'
                    : 'border-stone-200/80 bg-stone-50 text-stone-700 hover:border-stone-300 hover:bg-stone-100 dark:border-stone-800 dark:bg-stone-900/60 dark:text-stone-300 dark:hover:bg-stone-800'
                }`}
              >
                <span
                  className={`text-[10px] font-bold uppercase tracking-wide ${
                    active
                      ? 'text-emerald-100'
                      : isToday
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-stone-500 dark:text-stone-400'
                  }`}
                >
                  {isToday ? `${weekday} · Heute` : weekday}
                </span>
                <span className="mt-0.5 whitespace-nowrap text-xs font-extrabold tabular-nums">
                  {dayMonth}
                </span>
              </button>
            )
          })}
        </div>

        {/* Einkaufstag-Feld */}
        <div className="rounded-xl border border-stone-200/80 bg-stone-50/80 p-3 dark:border-stone-800 dark:bg-stone-900/50">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="input-shopping-date"
              className="flex items-center gap-2 text-sm font-bold text-stone-900 dark:text-stone-100"
            >
              <ShoppingBag className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
              <span>Einkaufstag</span>
            </label>

            <div className="flex items-center gap-1.5">
              {shoppingDate !== todayIso && (
                <button
                  type="button"
                  onClick={() => handleShoppingDateChange(todayIso)}
                  className="min-h-[36px] rounded-lg border border-stone-200 bg-white px-2.5 text-[11px] font-bold text-stone-700 hover:bg-stone-100 active:scale-95 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-200"
                >
                  Heute
                </button>
              )}
              {shoppingDate !== recommendedShoppingDate &&
                recommendedShoppingDate !== todayIso && (
                  <button
                    type="button"
                    onClick={() => handleShoppingDateChange(recommendedShoppingDate)}
                    className="min-h-[36px] rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100 active:scale-95 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                  >
                    Vortag ({formatDayMonth(recommendedShoppingDate)})
                  </button>
                )}
            </div>
          </div>

          <div className="mt-2 flex items-center gap-2">
            <input
              id="input-shopping-date"
              type="date"
              value={shoppingDate}
              onChange={(e) => handleShoppingDateChange(e.target.value)}
              className="min-h-[44px] flex-1 rounded-xl border border-stone-300 bg-white px-3 text-sm font-semibold text-stone-900 tabular-nums focus:border-emerald-600 focus:outline-none dark:border-stone-700 dark:bg-[#1a1f1c] dark:text-stone-100"
            />
            <span className="shrink-0 whitespace-nowrap rounded-xl bg-white px-3 py-2.5 text-xs font-bold text-emerald-800 tabular-nums shadow-2xs dark:bg-[#1a1f1c] dark:text-emerald-300">
              {formatWeekdayDate(shoppingDate, true)}
            </span>
          </div>
        </div>

        {/* Prospekt-Gültigkeits-Info oder Warnhinweis für den gewählten Einkaufstag */}
        {activeFlyerSummaries.length > 0 ? (
          <div
            id="active-flyers-info"
            className="flex items-start gap-2 rounded-xl border border-emerald-200/90 bg-emerald-50/75 px-3 py-2.5 text-xs text-emerald-950 dark:border-emerald-900/70 dark:bg-emerald-950/40 dark:text-emerald-200"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
            <p className="leading-snug">
              <span className="font-bold">
                Für Einkauf am {formatWeekdayDate(shoppingDate, false)} aktiv:{' '}
              </span>
              {activeFlyerSummaries
                .map(
                  (s) =>
                    `${SUPERMARKETS[s.market].name} (${formatDateRangeShort(s.validFrom, s.validUntil)})`,
                )
                .join(', ')}
            </p>
          </div>
        ) : (
          <div
            id="missing-flyer-warning"
            role="alert"
            className="space-y-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 dark:border-amber-800 dark:bg-amber-950/55 dark:text-amber-100"
          >
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" />
              <p className="leading-snug">
                <strong>
                  Für Einkauf am {formatWeekdayDate(shoppingDate, false)} ist noch kein Prospekt
                  geladen.
                </strong>{' '}
                Für Aldi Süd &amp; Lidl werden sonst Normalpreise verwendet.
              </p>
            </div>
            <button
              id="btn-upload-missing-flyer"
              type="button"
              onClick={onBack}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-amber-800 px-3 text-xs font-bold text-white transition-colors hover:bg-amber-900 active:scale-[0.98] dark:bg-amber-700 dark:hover:bg-amber-600"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Prospekt hochladen</span>
            </button>
          </div>
        )}
      </div>

      {/* Personen */}
      <div className="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs dark:border-stone-800 dark:bg-[#1a1f1c]">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Users className="h-4.5 w-4.5 text-emerald-700 dark:text-emerald-400" />
            <div>
              <h2 className="text-[15px] font-bold text-stone-900 dark:text-stone-100">
                Personen / Portionen
              </h2>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                In 0,5er-Schritten (ideal mit Kindern)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              id="btn-servings-minus"
              type="button"
              disabled={config.servings <= 1}
              onClick={() =>
                onChangeConfig({
                  ...config,
                  servings: Math.max(1, Math.round((config.servings - 0.5) * 2) / 2),
                })
              }
              aria-label="Portionen verringern"
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-stone-200 bg-stone-50 text-stone-700 transition-colors hover:bg-stone-100 active:scale-95 disabled:opacity-40 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-200"
            >
              <Minus className="h-4.5 w-4.5" />
            </button>
            <span
              id="servings-value"
              className="min-w-[46px] text-center text-lg font-extrabold text-stone-900 tabular-nums dark:text-stone-100"
            >
              {formatServings(config.servings)}
            </span>
            <button
              id="btn-servings-plus"
              type="button"
              disabled={config.servings >= 8}
              onClick={() =>
                onChangeConfig({
                  ...config,
                  servings: Math.min(8, Math.round((config.servings + 0.5) * 2) / 2),
                })
              }
              aria-label="Portionen erhöhen"
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-stone-200 bg-stone-50 text-stone-700 transition-colors hover:bg-stone-100 active:scale-95 disabled:opacity-40 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-200"
            >
              <Plus className="h-4.5 w-4.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Schnell-Filter */}
      <div className="space-y-3 rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs dark:border-stone-800 dark:bg-[#1a1f1c]">
        <button
          id="toggle-vegetarian"
          type="button"
          role="switch"
          aria-checked={config.vegetarianOnly}
          onClick={() =>
            onChangeConfig({ ...config, vegetarianOnly: !config.vegetarianOnly })
          }
          className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-xl bg-stone-50/90 px-3 py-2.5 text-left transition-colors hover:bg-stone-100 dark:bg-stone-900/60 dark:hover:bg-stone-800/80"
        >
          <div className="flex items-center gap-2.5">
            <span
              className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                config.vegetarianOnly
                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                  : 'bg-stone-200 text-stone-600 dark:bg-stone-800 dark:text-stone-400'
              }`}
            >
              <Leaf className="h-4.5 w-4.5" />
            </span>
            <div>
              <p className="text-sm font-bold text-stone-900 dark:text-stone-100">
                Nur Vegetarisch
              </p>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                {config.vegetarianOnly
                  ? 'Standardmäßig aktiv – 100 % vegetarisch'
                  : 'Gemischt – auch Gerichte mit Fleisch/Fisch'}
              </p>
            </div>
          </div>

          <span
            className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
              config.vegetarianOnly ? 'bg-emerald-600' : 'bg-stone-300 dark:bg-stone-700'
            }`}
          >
            <span
              className={`inline-block h-5.5 w-5.5 rounded-full bg-white shadow-xs transition-transform ${
                config.vegetarianOnly ? 'translate-x-5.5' : 'translate-x-1'
              }`}
            />
          </span>
        </button>

        <div>
          <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-stone-500 dark:text-stone-400">
            <Tag className="h-3.5 w-3.5" />
            <span>Optionale Tag-Filter</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {QUICK_FILTER_TAGS.map((tag) => {
              const selected = config.selectedTags.includes(tag)
              const label = tag === '20 Min' ? 'Max. 20 Min' : tag
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => toggleTag(tag)}
                  className={`min-h-[40px] rounded-full border px-3.5 text-xs font-semibold transition-all active:scale-95 ${
                    selected
                      ? 'border-emerald-700 bg-emerald-700 text-white dark:border-emerald-500 dark:bg-emerald-600'
                      : 'border-stone-200 bg-stone-50 text-stone-700 hover:border-stone-300 dark:border-stone-700 dark:bg-stone-900/50 dark:text-stone-300'
                  }`}
                >
                  {label}
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {/* Kontext-Zusammenfassung */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-stone-200/80 bg-stone-50/80 px-3.5 py-2.5 text-xs text-stone-600 dark:border-stone-800 dark:bg-stone-900/50 dark:text-stone-300">
        <span className="inline-flex items-center gap-1 font-medium">
          <Sparkles className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
          <strong>{eligibleRecipes.length}</strong> passende Gerichte bereit
        </span>
        {lockedCount > 0 && (
          <span className="text-stone-400">· {lockedCount} in 7-Tage-Sperre</span>
        )}
        <span className="text-stone-400">· {activeOfferCount} Angebote aktiv</span>
        {leftovers.length > 0 && (
          <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-300">
            <PackageOpen className="h-3.5 w-3.5" />
            {leftovers.length} {leftovers.length === 1 ? 'Rest' : 'Reste'} im Bonus
          </span>
        )}
        {isGeminiActive && (
          <span className="inline-flex items-center gap-1 font-semibold text-sky-700 dark:text-sky-300">
            · Gemini KI-Ideen aktiv
          </span>
        )}
      </div>

      {selectedDates.length === 0 && (
        <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
          Bitte wähle mindestens einen Kochtag im Kalender aus.
        </p>
      )}

      {selectedDates.length > 0 && eligibleRecipes.length < selectedDates.length && (
        <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
          Hinweis: Mit den aktiven Tag-Filtern passen nur {eligibleRecipes.length} Gerichte – die
          übrigen Tage werden automatisch aus dem Gesamtpool aufgefüllt.
        </p>
      )}

      <div className="flex gap-2.5 pt-1">
        <button
          type="button"
          disabled={isGenerating}
          onClick={onBack}
          className="flex min-h-[50px] items-center justify-center gap-1.5 rounded-2xl border border-stone-300 bg-white px-4 text-sm font-semibold text-stone-700 hover:bg-stone-50 active:scale-95 disabled:opacity-45 dark:border-stone-700 dark:bg-[#1a1f1c] dark:text-stone-200"
        >
          <ArrowLeft className="h-4 w-4" />
          Zurück
        </button>
        <button
          id="btn-generate-plan"
          type="button"
          disabled={isGenerating || selectedDates.length === 0}
          onClick={onGeneratePlan}
          className="flex min-h-[50px] flex-1 items-center justify-center gap-2 rounded-2xl bg-emerald-700 px-4 text-[15px] font-bold text-white shadow-sm transition-all hover:bg-emerald-800 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-55 dark:bg-emerald-600 dark:hover:bg-emerald-500"
        >
          {isGenerating ? (
            <>
              <Loader2 className="h-4.5 w-4.5 animate-spin" />
              <span>Gemini plant mit…</span>
            </>
          ) : (
            <>
              <Sparkles className="h-4.5 w-4.5" />
              <span>Essensplan erstellen</span>
            </>
          )}
        </button>
      </div>
    </section>
  )
}
