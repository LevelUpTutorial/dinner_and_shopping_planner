import {
  ArrowLeft,
  CalendarDays,
  Leaf,
  Loader2,
  Minus,
  PackageOpen,
  Plus,
  Sparkles,
  Tag,
  Users,
} from 'lucide-react'
import { QUICK_FILTER_TAGS } from '../../constants/markets'
import { getRotationStatus } from '../../services/scoring'
import type { LeftoverItem, PlannerConfig, Recipe } from '../../types'

interface Step2ConfigProps {
  config: PlannerConfig
  recipes: Recipe[]
  leftovers: LeftoverItem[]
  activeOfferCount: number
  isGeminiActive: boolean
  isGenerating: boolean
  onChangeConfig: (next: PlannerConfig) => void
  onBack: () => void
  onGeneratePlan: () => void
}

const DAY_OPTIONS = [1, 2, 3, 4, 5, 6, 7]

export function Step2Config({
  config,
  recipes,
  leftovers,
  activeOfferCount,
  isGeminiActive,
  isGenerating,
  onChangeConfig,
  onBack,
  onGeneratePlan,
}: Step2ConfigProps) {
  const toggleTag = (tag: string) => {
    const exists = config.selectedTags.includes(tag)
    onChangeConfig({
      ...config,
      selectedTags: exists
        ? config.selectedTags.filter((t) => t !== tag)
        : [...config.selectedTags, tag],
    })
  }

  const eligibleRecipes = recipes.filter((r) => {
    if (config.vegetarianOnly && !r.isVegetarian) return false
    if (getRotationStatus(r.lastCookedDate).status === 'locked') return false
    if (config.selectedTags.length > 0) {
      return config.selectedTags.every((t) =>
        t === '20 Min' ? r.prepTimeMin <= 20 || r.tags.includes('20 Min') : r.tags.includes(t),
      )
    }
    return true
  })

  const lockedCount = recipes.filter((r) => getRotationStatus(r.lastCookedDate).status === 'locked').length

  const formatServings = (val: number) =>
    Number.isInteger(val) ? `${val}` : val.toFixed(1).replace('.', ',')

  return (
    <section className="animate-fade-in space-y-4">
      {/* Tage */}
      <div className="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs dark:border-stone-800 dark:bg-[#1a1f1c]">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CalendarDays className="h-4.5 w-4.5 text-emerald-700 dark:text-emerald-400" />
            <h2 className="text-[15px] font-bold text-stone-900 dark:text-stone-100">
              Wie viele Tage planen?
            </h2>
          </div>
          <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-800 tabular-nums dark:bg-emerald-950 dark:text-emerald-300">
            {config.days} {config.days === 1 ? 'Tag' : 'Tage'}
          </span>
        </div>

        <div className="grid grid-cols-7 gap-1.5">
          {DAY_OPTIONS.map((d) => {
            const active = config.days === d
            return (
              <button
                key={d}
                id={`btn-days-${d}`}
                type="button"
                onClick={() => onChangeConfig({ ...config, days: d })}
                className={`flex min-h-[46px] items-center justify-center rounded-xl text-sm font-bold tabular-nums transition-all active:scale-95 ${
                  active
                    ? 'bg-emerald-700 text-white shadow-xs dark:bg-emerald-600'
                    : 'bg-stone-100 text-stone-700 hover:bg-stone-200 dark:bg-stone-800/80 dark:text-stone-300 dark:hover:bg-stone-800'
                }`}
              >
                {d}
              </button>
            )
          })}
        </div>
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

      {eligibleRecipes.length < config.days && (
        <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
          Hinweis: Mit den aktiven Tag-Filtern passen nur {eligibleRecipes.length} Gerichte – die übrigen Tage werden automatisch aus dem Gesamtpool aufgefüllt.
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
          disabled={isGenerating}
          onClick={onGeneratePlan}
          className="flex min-h-[50px] flex-1 items-center justify-center gap-2 rounded-2xl bg-emerald-700 px-4 text-[15px] font-bold text-white shadow-sm transition-all hover:bg-emerald-800 active:scale-[0.99] disabled:opacity-75 dark:bg-emerald-600 dark:hover:bg-emerald-500"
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
