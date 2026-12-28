import { AlertTriangle, RefreshCw, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { ToastAction } from '../ToastBanner'
import { PRIMARY_MARKETS } from '../../constants/markets'
import {
  aiService,
  isGeminiModelNotFoundError,
  type GeminiRuntimeConfig,
} from '../../services/aiService'
import {
  buildMarketComparisons,
  evaluateRecipeForPlan,
  findRadarMatches,
  generateMealPlan,
  getActiveOffersByMarket,
  resolveCookingDates,
  resolveShoppingDate,
  suggestReplacementForDay,
} from '../../services/scoring'
import type {
  AppState,
  MarketComparisonOption,
  MarketFlyerState,
  OfferItem,
  PlannedDay,
  PlannerConfig,
  RatingValue,
  Recipe,
  SupermarketId,
} from '../../types'
import { addDaysIso, formatWeekdayDate, toIsoDate } from '../../utils/dateAndFormat'
import { PlannerStepper, type PlannerStep } from './PlannerStepper'
import { Step1Flyers } from './Step1Flyers'
import { Step2Config } from './Step2Config'
import { Step3Proposals } from './Step3Proposals'
import { Step4Comparison } from './Step4Comparison'

interface PlannerTabProps {
  state: AppState
  step: PlannerStep
  onChangeStep: (step: PlannerStep) => void
  onUpdateFlyer: (market: SupermarketId, flyer: MarketFlyerState) => void
  onDeleteOffer: (market: SupermarketId, offerId: string) => void
  onClearFlyer: (market: SupermarketId) => void
  onAddManualOffer: (market: SupermarketId, offer: OfferItem) => void
  onAddOfferToShoppingList: (offer: OfferItem) => void
  onUpdatePlannerConfig: (config: PlannerConfig) => void
  onSetCurrentPlan: (plan: PlannedDay[], nextAiDrafts?: Recipe[]) => void
  onUpsertAiDraft: (recipe: Recipe) => void
  onRateRecipe: (recipeId: string, rating: RatingValue) => void
  onSaveToStaples: (recipeId: string) => void
  onFinalizeShoppingList: (
    option: MarketComparisonOption,
    selectedRadarOffers: OfferItem[],
  ) => void
  onOpenSettings: (options?: { reloadModels?: boolean }) => void
  onToast: (text: string, tone?: 'success' | 'info' | 'warning', action?: ToastAction) => void
}

export function PlannerTab({
  state,
  step,
  onChangeStep,
  onUpdateFlyer,
  onDeleteOffer,
  onClearFlyer,
  onAddManualOffer,
  onAddOfferToShoppingList,
  onUpdatePlannerConfig,
  onSetCurrentPlan,
  onUpsertAiDraft,
  onRateRecipe,
  onSaveToStaples,
  onFinalizeShoppingList,
  onOpenSettings,
  onToast,
}: PlannerTabProps) {
  const [swappedHistoryByDay, setSwappedHistoryByDay] = useState<Record<number, string[]>>({})
  const [pendingAlternativeByDay, setPendingAlternativeByDay] = useState<
    Record<number, { recipeName: string; day: PlannedDay } | undefined>
  >({})
  const [selectedRadarOfferIds, setSelectedRadarOfferIds] = useState<string[]>([])
  const [isGeneratingPlan, setIsGeneratingPlan] = useState(false)
  const [generatingDayIndex, setGeneratingDayIndex] = useState<number | null>(null)
  const [modelNotFoundAlert, setModelNotFoundAlert] = useState<{
    modelId: string
    message: string
  } | null>(null)

  const geminiConfig: GeminiRuntimeConfig = useMemo(
    () => ({
      apiKey: state.settings.geminiApiKey,
      model: state.settings.geminiModel,
    }),
    [state.settings.geminiApiKey, state.settings.geminiModel],
  )
  const isGeminiActive = aiService.isGeminiConfigured(geminiConfig)

  const activeModelNotFoundAlert =
    modelNotFoundAlert && modelNotFoundAlert.modelId === state.settings.geminiModel
      ? modelNotFoundAlert.message
      : null

  const notifyModelNotFound = (message: string) => {
    setModelNotFoundAlert({ modelId: state.settings.geminiModel, message })
    onToast(message, 'warning', {
      label: 'Einstellungen öffnen & neu laden',
      onClick: () => onOpenSettings({ reloadModels: true }),
    })
  }

  const combinedRecipes = useMemo(
    () => [...state.recipes, ...state.aiDraftRecipes],
    [state.recipes, state.aiDraftRecipes],
  )
  const savedRecipeIds = useMemo(
    () => new Set(state.recipes.map((r) => r.id)),
    [state.recipes],
  )

  const cookingDates = useMemo(
    () => resolveCookingDates(state.plannerConfig),
    [state.plannerConfig],
  )
  const shoppingDateIso = useMemo(
    () => resolveShoppingDate(state.plannerConfig),
    [state.plannerConfig],
  )

  const activePrimaryOffers = useMemo(
    () => getActiveOffersByMarket(state.flyers, PRIMARY_MARKETS, shoppingDateIso),
    [state.flyers, shoppingDateIso],
  )

  const allConfirmed =
    state.currentPlan.length > 0 && state.currentPlan.every((d) => d.confirmed)

  const maxReachableStep: PlannerStep = allConfirmed
    ? 4
    : state.currentPlan.length > 0
      ? 3
      : 2

  const handleGeneratePlan = async () => {
    const basePlan = generateMealPlan({
      recipes: state.recipes,
      flyers: state.flyers,
      leftovers: state.leftovers,
      preferences: state.preferences,
      config: state.plannerConfig,
      discoverySlotsPerPlan: state.settings.discoverySlotsPerPlan,
    })

    if (basePlan.length === 0) {
      onToast('Keine passenden Gerichte gefunden – bitte Filter anpassen.', 'warning')
      return
    }

    setSwappedHistoryByDay({})
    setPendingAlternativeByDay({})

    // Falls Gemini API-Key hinterlegt und Entdeckungs-/Variations-Slots gewünscht: KI-Vorschläge generieren
    const desiredAiSlots =
      isGeminiActive && basePlan.length >= 2
        ? Math.min(state.settings.discoverySlotsPerPlan, Math.max(0, basePlan.length - 1))
        : 0

    if (desiredAiSlots === 0) {
      onSetCurrentPlan(basePlan, [])
      onChangeStep(3)
      onToast(`Essensplan für ${basePlan.length} Tage erstellt!`, 'success')
      return
    }

    setIsGeneratingPlan(true)
    const nextPlan = [...basePlan]
    const createdAiDrafts: Recipe[] = []
    const usedNames = basePlan
      .map((d) => state.recipes.find((r) => r.id === d.recipeId)?.name)
      .filter((n): n is string => Boolean(n))

    const targetSlotIndices: { dayIndex: number; mode: 'variation' | 'discovery' }[] = []
    if (desiredAiSlots >= 1) {
      const idx1 = basePlan.length >= 3 ? 2 : basePlan.length - 1
      targetSlotIndices.push({
        dayIndex: idx1,
        mode: desiredAiSlots === 1 ? 'discovery' : 'variation',
      })
    }
    if (desiredAiSlots >= 2 && basePlan.length >= 4) {
      targetSlotIndices.push({ dayIndex: basePlan.length - 1, mode: 'discovery' })
    }

    let aiFallbackWarning = false
    let modelNotFoundMsg: string | null = null

    for (const slot of targetSlotIndices) {
      try {
        const aiRecipe = await aiService.generateRecipeSuggestion(
          {
            mode: slot.mode,
            config: state.plannerConfig,
            activeOffers: activePrimaryOffers,
            leftovers: state.leftovers,
            stapleRecipes: state.recipes.filter((r) => r.kind === 'staple'),
            allRecipes: state.recipes,
            preferences: state.preferences,
            excludedRecipeNames: usedNames,
          },
          geminiConfig,
        )

        if (aiRecipe) {
          createdAiDrafts.push(aiRecipe)
          usedNames.push(aiRecipe.name)

          const slotDate =
            nextPlan[slot.dayIndex]?.date ??
            cookingDates[slot.dayIndex] ??
            addDaysIso(toIsoDate(), slot.dayIndex)

          const evaluated = evaluateRecipeForPlan(aiRecipe, {
            servings: state.plannerConfig.servings,
            activePrimaryOffers,
            availableLeftovers: state.leftovers,
            preferences: state.preferences,
            openPackagePool: {},
            dayLabel: formatWeekdayDate(slotDate, true),
            todayIso: slotDate,
          })

          nextPlan[slot.dayIndex] = {
            dayIndex: slot.dayIndex,
            date: slotDate,
            recipeId: aiRecipe.id,
            confirmed: false,
            score: evaluated.score,
            estimatedCost: evaluated.estimatedCost,
            estimatedSavings: evaluated.estimatedSavings,
            matchedOffers: evaluated.matchedOffers,
            matchedLeftovers: evaluated.matchedLeftovers,
            synergyNotes: evaluated.synergyNotes,
          }
        }
      } catch (err) {
        if (isGeminiModelNotFoundError(err)) {
          modelNotFoundMsg =
            err instanceof Error
              ? err.message
              : `Das gespeicherte Gemini-Modell „${geminiConfig.model}“ existiert nicht mehr (404). Bitte lade die Modellliste in den Einstellungen neu.`
          break
        }
        aiFallbackWarning = true
      }
    }

    setIsGeneratingPlan(false)
    onSetCurrentPlan(nextPlan, createdAiDrafts)
    onChangeStep(3)

    if (modelNotFoundMsg) {
      notifyModelNotFound(modelNotFoundMsg)
    } else if (createdAiDrafts.length > 0) {
      onToast(
        `Essensplan erstellt inkl. ${createdAiDrafts.length} Gemini KI-${createdAiDrafts.length === 1 ? 'Vorschlag' : 'Vorschlägen'}!`,
        'success',
      )
    } else if (aiFallbackWarning) {
      onToast(
        'Plan erstellt (lokaler Fallback, Gemini war kurzzeitig nicht erreichbar).',
        'warning',
      )
    } else {
      onToast(`Essensplan für ${nextPlan.length} Tage erstellt!`, 'success')
    }
  }

  const handleGenerateAiDay = async (dayIndex: number, mode: 'variation' | 'discovery') => {
    if (!isGeminiActive) return
    setGeneratingDayIndex(dayIndex)

    const currentNames = state.currentPlan
      .map((d) => combinedRecipes.find((r) => r.id === d.recipeId)?.name)
      .filter((n): n is string => Boolean(n))
    const prevSwappedNames = (swappedHistoryByDay[dayIndex] ?? [])
      .map((id) => combinedRecipes.find((r) => r.id === id)?.name)
      .filter((n): n is string => Boolean(n))

    try {
      const aiRecipe = await aiService.generateRecipeSuggestion(
        {
          mode,
          config: state.plannerConfig,
          activeOffers: activePrimaryOffers,
          leftovers: state.leftovers,
          stapleRecipes: state.recipes.filter((r) => r.kind === 'staple'),
          allRecipes: combinedRecipes,
          preferences: state.preferences,
          excludedRecipeNames: Array.from(new Set([...currentNames, ...prevSwappedNames])),
        },
        geminiConfig,
      )

      if (!aiRecipe) {
        onToast('Gemini konnte keinen passenden Vorschlag erstellen.', 'warning')
        return
      }

      onUpsertAiDraft(aiRecipe)

      const existingDay = state.currentPlan.find((d) => d.dayIndex === dayIndex)
      const dayDate =
        existingDay?.date ?? cookingDates[dayIndex] ?? addDaysIso(toIsoDate(), dayIndex)

      const evaluated = evaluateRecipeForPlan(aiRecipe, {
        servings: state.plannerConfig.servings,
        activePrimaryOffers,
        availableLeftovers: state.leftovers,
        preferences: state.preferences,
        openPackagePool: {},
        dayLabel: formatWeekdayDate(dayDate, true),
        todayIso: dayDate,
      })

      const newDay: PlannedDay = {
        dayIndex,
        date: dayDate,
        recipeId: aiRecipe.id,
        confirmed: false,
        score: evaluated.score,
        estimatedCost: evaluated.estimatedCost,
        estimatedSavings: evaluated.estimatedSavings,
        matchedOffers: evaluated.matchedOffers,
        matchedLeftovers: evaluated.matchedLeftovers,
        synergyNotes: evaluated.synergyNotes,
      }

      const nextPlan = state.currentPlan.map((d) => (d.dayIndex === dayIndex ? newDay : d))
      onSetCurrentPlan(nextPlan)
      setPendingAlternativeByDay((prev) => ({ ...prev, [dayIndex]: undefined }))
      onToast(
        mode === 'variation'
          ? `Neue KI-Variante „${aiRecipe.name}“ geladen!`
          : `Neue KI-Entdeckung „${aiRecipe.name}“ geladen!`,
        'success',
      )
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'KI-Vorschlag fehlgeschlagen.'
      if (isGeminiModelNotFoundError(err)) {
        notifyModelNotFound(msg)
      } else {
        onToast(msg, 'warning')
      }
    } finally {
      setGeneratingDayIndex(null)
    }
  }

  const handleToggleConfirmDay = (dayIndex: number) => {
    const next = state.currentPlan.map((d) =>
      d.dayIndex === dayIndex ? { ...d, confirmed: !d.confirmed } : d,
    )
    onSetCurrentPlan(next)
  }

  const handleConfirmAllDays = () => {
    onSetCurrentPlan(state.currentPlan.map((d) => ({ ...d, confirmed: true })))
    onToast('Alle Tage bestätigt – bereit für den Preisvergleich!', 'success')
  }

  const handleSwapDay = (dayIndex: number) => {
    const currentDay = state.currentPlan.find((d) => d.dayIndex === dayIndex)
    if (!currentDay) return

    const currentRecipe = combinedRecipes.find((r) => r.id === currentDay.recipeId)
    // Wenn der Nutzer auf einem KI-Entwurf "Neu" drückt und Gemini aktiv ist, direkt frische KI-Alternative laden
    if (isGeminiActive && currentRecipe?.aiGenerated) {
      const mode = currentRecipe.kind === 'variation' ? 'variation' : 'discovery'
      setSwappedHistoryByDay((prev) => ({
        ...prev,
        [dayIndex]: Array.from(new Set([...(prev[dayIndex] ?? []), currentDay.recipeId])),
      }))
      void handleGenerateAiDay(dayIndex, mode)
      return
    }

    const prevExcluded = swappedHistoryByDay[dayIndex] ?? []
    const nextExcluded = Array.from(new Set([...prevExcluded, currentDay.recipeId]))

    let replacement = suggestReplacementForDay({
      dayIndex,
      currentPlan: state.currentPlan,
      excludedRecipeIds: nextExcluded,
      recipes: state.recipes,
      flyers: state.flyers,
      leftovers: state.leftovers,
      preferences: state.preferences,
      config: state.plannerConfig,
    })

    if (!replacement && prevExcluded.length > 0) {
      setSwappedHistoryByDay((prev) => ({ ...prev, [dayIndex]: [currentDay.recipeId] }))
      replacement = suggestReplacementForDay({
        dayIndex,
        currentPlan: state.currentPlan,
        excludedRecipeIds: [currentDay.recipeId],
        recipes: state.recipes,
        flyers: state.flyers,
        leftovers: state.leftovers,
        preferences: state.preferences,
        config: state.plannerConfig,
      })
    } else {
      setSwappedHistoryByDay((prev) => ({ ...prev, [dayIndex]: nextExcluded }))
    }

    if (!replacement) {
      onToast('Keine weitere freie Alternative verfügbar.', 'info')
      return
    }

    const nextPlan = state.currentPlan.map((d) => (d.dayIndex === dayIndex ? replacement! : d))
    onSetCurrentPlan(nextPlan)
    setPendingAlternativeByDay((prev) => ({ ...prev, [dayIndex]: undefined }))
  }

  const handleRateInPlan = (dayIndex: number, recipeId: string, rating: RatingValue) => {
    const recipe = combinedRecipes.find((r) => r.id === recipeId)
    const isTogglingOff = recipe?.rating === rating
    onRateRecipe(recipeId, rating)

    if (!recipe || isTogglingOff) {
      setPendingAlternativeByDay((prev) => ({ ...prev, [dayIndex]: undefined }))
      return
    }

    if (rating === 'down' && (recipe.kind === 'discovery' || recipe.kind === 'variation')) {
      const alt = suggestReplacementForDay({
        dayIndex,
        currentPlan: state.currentPlan,
        excludedRecipeIds: [recipeId],
        recipes: state.recipes,
        flyers: state.flyers,
        leftovers: state.leftovers,
        preferences: state.preferences,
        config: state.plannerConfig,
      })
      if (alt) {
        const altRecipe = state.recipes.find((r) => r.id === alt.recipeId)
        if (altRecipe) {
          setPendingAlternativeByDay((prev) => ({
            ...prev,
            [dayIndex]: { recipeName: altRecipe.name, day: alt },
          }))
          onToast('Präferenz gespeichert – direkte Alternative bereit.', 'info')
          return
        }
      }
    }

    onToast(
      rating === 'up'
        ? 'Daumen hoch im Präferenzprofil gespeichert.'
        : 'Daumen runter im Präferenzprofil gespeichert.',
      'info',
    )
  }

  const handleAcceptAlternative = (dayIndex: number) => {
    const alt = pendingAlternativeByDay[dayIndex]
    if (!alt) return
    onSetCurrentPlan(state.currentPlan.map((d) => (d.dayIndex === dayIndex ? alt.day : d)))
    setPendingAlternativeByDay((prev) => ({ ...prev, [dayIndex]: undefined }))
    const dayLabel = alt.day.date
      ? formatWeekdayDate(alt.day.date, true)
      : `Tag ${dayIndex + 1}`
    onToast(`„${alt.recipeName}“ für ${dayLabel} übernommen.`, 'success')
  }

  const comparisons = useMemo(() => {
    if (state.currentPlan.length === 0) return null
    return buildMarketComparisons({
      plan: state.currentPlan,
      recipes: combinedRecipes,
      servings: state.plannerConfig.servings,
      leftovers: state.leftovers,
      flyers: state.flyers,
      shoppingDateIso,
    })
  }, [
    state.currentPlan,
    combinedRecipes,
    state.plannerConfig.servings,
    state.leftovers,
    state.flyers,
    shoppingDateIso,
  ])

  const radarMatches = useMemo(
    () => findRadarMatches(state.radarItems, state.flyers, shoppingDateIso),
    [state.radarItems, state.flyers, shoppingDateIso],
  )

  const handleToggleRadarOffer = (offerId: string) => {
    setSelectedRadarOfferIds((prev) =>
      prev.includes(offerId) ? prev.filter((id) => id !== offerId) : [...prev, offerId],
    )
  }

  const handleSelectStrategy = (option: MarketComparisonOption) => {
    const selectedOffers = radarMatches
      .filter((m) => selectedRadarOfferIds.includes(m.offer.id))
      .map((m) => m.offer)
    const uniqueOffers = Array.from(new Map(selectedOffers.map((o) => [o.id, o])).values())
    onFinalizeShoppingList(option, uniqueOffers)
    setSelectedRadarOfferIds([])
  }

  return (
    <div className="space-y-4">
      <PlannerStepper
        currentStep={step}
        maxReachableStep={maxReachableStep}
        onSelectStep={onChangeStep}
      />

      {activeModelNotFoundAlert && (
        <div
          id="gemini-model-404-banner"
          role="alert"
          className="animate-fade-in rounded-2xl border border-amber-300 bg-amber-50 p-3.5 shadow-2xs dark:border-amber-800 dark:bg-amber-950/60"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4.5 w-4.5 shrink-0 text-amber-700 dark:text-amber-300" />
            <div className="min-w-0 flex-1 space-y-2">
              <p className="text-xs font-bold text-amber-950 dark:text-amber-100">
                Gespeichertes Gemini-Modell nicht mehr verfügbar (404)
              </p>
              <p className="text-xs leading-snug text-amber-900 dark:text-amber-200">
                {activeModelNotFoundAlert}
              </p>
              <button
                id="btn-404-open-settings"
                type="button"
                onClick={() => onOpenSettings({ reloadModels: true })}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-amber-800 px-3 text-xs font-bold text-white transition-colors hover:bg-amber-900 active:scale-[0.98] dark:bg-amber-700 dark:hover:bg-amber-600"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>In Einstellungen neu laden</span>
              </button>
            </div>
            <button
              type="button"
              onClick={() => setModelNotFoundAlert(null)}
              aria-label="Hinweis schließen"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-amber-800 hover:bg-amber-200/60 dark:text-amber-200 dark:hover:bg-amber-900/60"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {step === 1 && (
        <Step1Flyers
          flyers={state.flyers}
          radarItems={state.radarItems}
          shoppingItems={state.shoppingList.items}
          geminiConfig={geminiConfig}
          radarNotificationsEnabled={state.settings.radarNotificationsEnabled}
          onUpdateFlyer={onUpdateFlyer}
          onDeleteOffer={onDeleteOffer}
          onClearFlyer={onClearFlyer}
          onAddManualOffer={onAddManualOffer}
          onAddOfferToShoppingList={onAddOfferToShoppingList}
          onOpenSettings={onOpenSettings}
          onGeminiModelNotFound={notifyModelNotFound}
          onNext={() => onChangeStep(2)}
          onToast={onToast}
        />
      )}

      {step === 2 && (
        <Step2Config
          config={state.plannerConfig}
          flyers={state.flyers}
          recipes={state.recipes}
          leftovers={state.leftovers}
          activeOfferCount={activePrimaryOffers.length}
          isGeminiActive={isGeminiActive}
          isGenerating={isGeneratingPlan}
          onChangeConfig={onUpdatePlannerConfig}
          onBack={() => onChangeStep(1)}
          onGeneratePlan={() => void handleGeneratePlan()}
        />
      )}

      {step === 3 && (
        <Step3Proposals
          plan={state.currentPlan}
          recipes={combinedRecipes}
          savedRecipeIds={savedRecipeIds}
          servings={state.plannerConfig.servings}
          shoppingDate={shoppingDateIso}
          isGeminiActive={isGeminiActive}
          isRegeneratingAll={isGeneratingPlan}
          generatingDayIndex={generatingDayIndex}
          pendingAlternativeByDay={pendingAlternativeByDay}
          onToggleConfirmDay={handleToggleConfirmDay}
          onConfirmAllDays={handleConfirmAllDays}
          onSwapDay={handleSwapDay}
          onGenerateAiDay={(dayIndex, mode) => void handleGenerateAiDay(dayIndex, mode)}
          onAcceptAlternative={handleAcceptAlternative}
          onDismissAlternative={(dayIndex) =>
            setPendingAlternativeByDay((prev) => ({ ...prev, [dayIndex]: undefined }))
          }
          onRateRecipe={handleRateInPlan}
          onSaveToStaples={onSaveToStaples}
          onRegenerateAll={() => void handleGeneratePlan()}
          onBack={() => onChangeStep(2)}
          onProceedToComparison={() => onChangeStep(4)}
        />
      )}

      {step === 4 && comparisons && (
        <Step4Comparison
          aldiOnly={comparisons.aldiOnly}
          lidlOnly={comparisons.lidlOnly}
          combined={comparisons.combined}
          savingsVsAldi={comparisons.savingsVsAldi}
          savingsVsLidl={comparisons.savingsVsLidl}
          shoppingDate={shoppingDateIso}
          cookingDates={state.currentPlan.map((d) => d.date).filter(Boolean)}
          radarMatches={radarMatches}
          selectedRadarOfferIds={selectedRadarOfferIds}
          onToggleRadarOffer={handleToggleRadarOffer}
          onSelectStrategy={handleSelectStrategy}
          onBack={() => onChangeStep(3)}
        />
      )}
    </div>
  )
}
