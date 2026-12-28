import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { BottomNav } from './components/BottomNav'
import { Header } from './components/Header'
import { LeftoversTab } from './components/leftovers/LeftoversTab'
import type { PlannerStep } from './components/planner/PlannerStepper'
import { PlannerTab } from './components/planner/PlannerTab'
import { RadarTab } from './components/radar/RadarTab'
import { RecipesTab } from './components/recipes/RecipesTab'
import { SettingsModal } from './components/SettingsModal'
import { ShoppingTab } from './components/shopping/ShoppingTab'
import { ToastBanner, type ToastAction, type ToastMessage } from './components/ToastBanner'
import { applyRecipeRating, findRadarMatches } from './services/scoring'
import {
  importAppStateJson,
  loadAppState,
  resetToDemoState,
  saveAppState,
} from './services/storage'
import type {
  AppSettings,
  AppState,
  CookingHistoryEntry,
  LeftoverItem,
  MarketComparisonOption,
  MarketFlyerState,
  OfferItem,
  PlannedDay,
  PlannerConfig,
  RadarItem,
  RatingValue,
  Recipe,
  ShoppingItem,
  SupermarketId,
  TabId,
} from './types'
import { addDaysIso, createId, formatAmount, toIsoDate } from './utils/dateAndFormat'

export default function App() {
  const [state, setState] = useState<AppState>(() => loadAppState())
  const [activeTab, setActiveTab] = useState<TabId>('planner')
  const [plannerStep, setPlannerStep] = useState<PlannerStep>(1)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [settingsReloadModelsToken, setSettingsReloadModelsToken] = useState(0)
  const [toast, setToast] = useState<ToastMessage | null>(null)
  const toastTimerRef = useRef<number | null>(null)

  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : false,
  )

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const listener = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches)
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', listener)
      return () => mq.removeEventListener('change', listener)
    }
    mq.addListener(listener)
    return () => mq.removeListener(listener)
  }, [])

  const isDarkResolved =
    state.settings.theme === 'dark' ||
    (state.settings.theme === 'system' && systemPrefersDark)

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDarkResolved)
    const themeColorMeta = document.querySelector('meta[name="theme-color"]')
    if (themeColorMeta) {
      themeColorMeta.setAttribute('content', isDarkResolved ? '#101311' : '#15803d')
    }
  }, [isDarkResolved])

  useEffect(() => {
    saveAppState(state)
  }, [state])

  const showToast = useCallback(
    (text: string, tone: ToastMessage['tone'] = 'success', action?: ToastAction) => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current)
      }
      setToast({ id: Date.now(), text, tone, action })
      toastTimerRef.current = window.setTimeout(
        () => {
          setToast(null)
        },
        action ? 9000 : 3600,
      )
    },
    [],
  )

  const handleOpenSettings = useCallback((options?: { reloadModels?: boolean }) => {
    if (options?.reloadModels) {
      setSettingsReloadModelsToken((n) => n + 1)
    }
    setSettingsOpen(true)
  }, [])

  const handleToggleTheme = () => {
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        theme: isDarkResolved ? 'light' : 'dark',
      },
    }))
  }

  // ==================== FLYER HANDLERS ====================
  const handleUpdateFlyer = (market: SupermarketId, flyer: MarketFlyerState) => {
    setState((prev) => ({
      ...prev,
      flyers: { ...prev.flyers, [market]: flyer },
    }))
  }

  const handleDeleteOffer = (market: SupermarketId, offerId: string) => {
    setState((prev) => ({
      ...prev,
      flyers: {
        ...prev.flyers,
        [market]: {
          ...prev.flyers[market],
          offers: prev.flyers[market].offers.filter((o) => o.id !== offerId),
        },
      },
    }))
  }

  const handleClearFlyer = (market: SupermarketId) => {
    setState((prev) => ({
      ...prev,
      flyers: {
        ...prev.flyers,
        [market]: {
          market,
          lastUploadedAt: null,
          sourceFileName: null,
          validFrom: null,
          validUntil: null,
          offers: [],
        },
      },
    }))
  }

  const handleAddManualOffer = (market: SupermarketId, offer: OfferItem) => {
    setState((prev) => {
      const existing = prev.flyers[market]
      return {
        ...prev,
        flyers: {
          ...prev.flyers,
          [market]: {
            ...existing,
            validFrom: existing.validFrom ?? offer.validFrom,
            validUntil: existing.validUntil ?? offer.validUntil,
            offers: [offer, ...existing.offers],
          },
        },
      }
    })
  }

  // ==================== PLANNER & RECIPE HANDLERS ====================
  const handleUpdatePlannerConfig = (plannerConfig: PlannerConfig) => {
    setState((prev) => ({ ...prev, plannerConfig }))
  }

  const handleSetCurrentPlan = (currentPlan: PlannedDay[], nextAiDrafts?: Recipe[]) => {
    setState((prev) => ({
      ...prev,
      currentPlan,
      aiDraftRecipes: nextAiDrafts !== undefined ? nextAiDrafts : prev.aiDraftRecipes,
    }))
  }

  const handleUpsertAiDraft = (recipe: Recipe) => {
    setState((prev) => ({
      ...prev,
      aiDraftRecipes: [
        recipe,
        ...prev.aiDraftRecipes.filter((r) => r.id !== recipe.id),
      ],
    }))
  }

  const handleRateRecipe = (recipeId: string, rating: RatingValue) => {
    setState((prev) => {
      const inLibrary = prev.recipes.find((r) => r.id === recipeId)
      if (inLibrary) {
        const { updatedRecipe, updatedPreferences } = applyRecipeRating(
          inLibrary,
          rating,
          prev.preferences,
        )
        return {
          ...prev,
          recipes: prev.recipes.map((r) => (r.id === recipeId ? updatedRecipe : r)),
          preferences: updatedPreferences,
        }
      }

      const inDrafts = prev.aiDraftRecipes.find((r) => r.id === recipeId)
      if (inDrafts) {
        const { updatedRecipe, updatedPreferences } = applyRecipeRating(
          inDrafts,
          rating,
          prev.preferences,
        )
        return {
          ...prev,
          aiDraftRecipes: prev.aiDraftRecipes.map((r) =>
            r.id === recipeId ? updatedRecipe : r,
          ),
          preferences: updatedPreferences,
        }
      }

      return prev
    })
  }

  const handleSaveToStaples = (recipeId: string) => {
    setState((prev) => {
      const inDrafts = prev.aiDraftRecipes.find((r) => r.id === recipeId)
      if (inDrafts) {
        const promoted: Recipe = {
          ...inDrafts,
          kind: 'staple',
          variantNote: undefined,
          rating: inDrafts.rating ?? 'up',
        }
        return {
          ...prev,
          recipes: [promoted, ...prev.recipes],
          aiDraftRecipes: prev.aiDraftRecipes.filter((r) => r.id !== recipeId),
        }
      }

      const inLibrary = prev.recipes.find((r) => r.id === recipeId)
      if (!inLibrary) return prev
      return {
        ...prev,
        recipes: prev.recipes.map((r) =>
          r.id === recipeId ? { ...r, kind: 'staple', variantNote: undefined } : r,
        ),
      }
    })
    showToast('Gericht dauerhaft in deinen Stammgerichten gespeichert!', 'success')
  }

  const handleAddRecipe = (recipe: Recipe) => {
    setState((prev) => ({ ...prev, recipes: [recipe, ...prev.recipes] }))
  }

  const handleUpdateRecipe = (recipe: Recipe) => {
    setState((prev) => ({
      ...prev,
      recipes: prev.recipes.map((r) => (r.id === recipe.id ? recipe : r)),
    }))
  }

  const handleDeleteRecipe = (recipeId: string) => {
    setState((prev) => ({
      ...prev,
      recipes: prev.recipes.filter((r) => r.id !== recipeId),
      currentPlan: prev.currentPlan.filter((d) => d.recipeId !== recipeId),
    }))
  }

  const handleMarkCookedToday = (recipeId: string) => {
    const today = toIsoDate()
    setState((prev) => {
      const recipe = prev.recipes.find((r) => r.id === recipeId)
      if (!recipe) return prev
      const historyEntry: CookingHistoryEntry = {
        id: createId('hist'),
        recipeId,
        recipeName: recipe.name,
        cookedDate: today,
        servings: prev.plannerConfig.servings,
      }
      return {
        ...prev,
        recipes: prev.recipes.map((r) =>
          r.id === recipeId ? { ...r, lastCookedDate: today } : r,
        ),
        cookingHistory: [historyEntry, ...prev.cookingHistory],
      }
    })
  }

  // ==================== FINALIZE SHOPPING LIST ====================
  const handleFinalizeShoppingList = (
    option: MarketComparisonOption,
    selectedRadarOffers: OfferItem[],
  ) => {
    const today = toIsoDate()
    const radarShoppingItems: ShoppingItem[] = selectedRadarOffers.map((offer) => ({
      id: createId('shop_rad'),
      name: offer.title,
      normalizedKey: offer.normalizedKey,
      amount: offer.packageSize,
      unit: offer.packageUnit,
      displayQuantity: '1x',
      packagesToBuy: 1,
      packageInfo: offer.unitText,
      category: offer.category,
      market: offer.market,
      estimatedPrice: offer.price,
      regularPrice: offer.regularPrice,
      isOffer: true,
      offerTitle: offer.title,
      offerSavings: Math.max(0, Math.round((offer.regularPrice - offer.price) * 100) / 100),
      checked: false,
      source: 'radar',
    }))

    setState((prev) => {
      const allKnownRecipes = [...prev.recipes, ...prev.aiDraftRecipes]
      const plannedIds = prev.currentPlan.map((d) => d.recipeId)
      const plannedDateByRecipeId = new Map<string, string>()

      const newHistoryEntries: CookingHistoryEntry[] = prev.currentPlan.map((day) => {
        const rec = allKnownRecipes.find((r) => r.id === day.recipeId)
        const plannedDate =
          day.date || prev.plannerConfig.cookingDates[day.dayIndex] || addDaysIso(today, day.dayIndex)
        const existingDate = plannedDateByRecipeId.get(day.recipeId)
        if (!existingDate || plannedDate > existingDate) {
          plannedDateByRecipeId.set(day.recipeId, plannedDate)
        }
        return {
          id: createId('hist'),
          recipeId: day.recipeId,
          recipeName: rec?.name ?? 'Gericht',
          cookedDate: plannedDate,
          servings: prev.plannerConfig.servings,
        }
      })

      const updatedRecipes = prev.recipes.map((r) => {
        const exactCookedDate = plannedDateByRecipeId.get(r.id)
        if (!exactCookedDate) return r
        return { ...r, lastCookedDate: exactCookedDate }
      })

      let nextLeftovers: LeftoverItem[] = prev.leftovers
        .map((left) => {
          const deduction = option.deductedLeftovers.find((d) => d.leftoverId === left.id)
          if (!deduction) return left
          return { ...left, amount: deduction.remainingAmount }
        })
        .filter((left) => left.amount > 0.01)

      for (const proj of option.projectedLeftovers) {
        const existingIdx = nextLeftovers.findIndex(
          (l) => l.normalizedKey === proj.normalizedKey && l.unit === proj.unit,
        )
        if (existingIdx >= 0) {
          nextLeftovers[existingIdx] = {
            ...nextLeftovers[existingIdx],
            amount:
              Math.round((nextLeftovers[existingIdx].amount + proj.amount) * 100) / 100,
            note: proj.note,
            source: 'auto_plan',
            createdAt: today,
          }
        } else {
          nextLeftovers = [
            ...nextLeftovers,
            {
              id: createId('left_auto'),
              name: proj.name,
              normalizedKey: proj.normalizedKey,
              amount: proj.amount,
              unit: proj.unit,
              category: proj.category,
              note: proj.note,
              source: 'auto_plan',
              createdAt: today,
            },
          ]
        }
      }

      const finalItems = [...option.items, ...radarShoppingItems]
      const finalizedCookingDates = prev.currentPlan.map(
        (day) =>
          day.date ||
          prev.plannerConfig.cookingDates[day.dayIndex] ||
          addDaysIso(today, day.dayIndex),
      )

      return {
        ...prev,
        recipes: updatedRecipes,
        cookingHistory: [...newHistoryEntries, ...prev.cookingHistory].slice(0, 120),
        leftovers: nextLeftovers,
        shoppingList: {
          id: createId('list'),
          createdAt: today,
          daysCount: prev.currentPlan.length,
          shoppingDate: prev.plannerConfig.shoppingDate || today,
          cookingDates: finalizedCookingDates,
          servings: prev.plannerConfig.servings,
          strategy: option.strategy,
          items: finalItems,
          plannedRecipeIds: plannedIds,
        },
      }
    })

    setActiveTab('shopping')
    const leftoverMsg =
      option.projectedLeftovers.length > 0
        ? ` (${option.projectedLeftovers.length} Packungsreste vorgemerkt)`
        : ''
    showToast(`Einkaufsliste für ${option.label} erstellt!${leftoverMsg}`, 'success')
  }

  // ==================== SHOPPING LIST HANDLERS ====================
  const handleToggleShoppingItem = (itemId: string) => {
    setState((prev) => ({
      ...prev,
      shoppingList: {
        ...prev.shoppingList,
        items: prev.shoppingList.items.map((item) =>
          item.id === itemId ? { ...item, checked: !item.checked } : item,
        ),
      },
    }))
  }

  const handleDeleteShoppingItem = (itemId: string) => {
    setState((prev) => ({
      ...prev,
      shoppingList: {
        ...prev.shoppingList,
        items: prev.shoppingList.items.filter((item) => item.id !== itemId),
      },
    }))
  }

  const handleAddManualShoppingItem = (item: ShoppingItem) => {
    setState((prev) => ({
      ...prev,
      shoppingList: {
        ...prev.shoppingList,
        items: [item, ...prev.shoppingList.items],
      },
    }))
  }

  const handleClearCheckedShoppingItems = () => {
    setState((prev) => ({
      ...prev,
      shoppingList: {
        ...prev.shoppingList,
        items: prev.shoppingList.items.filter((item) => !item.checked),
      },
    }))
    showToast('Abgehakte Artikel entfernt.', 'info')
  }

  // ==================== RADAR HANDLERS ====================
  const handleAddRadarItem = (item: RadarItem) => {
    setState((prev) => ({ ...prev, radarItems: [item, ...prev.radarItems] }))
  }

  const handleUpdateRadarItem = (item: RadarItem) => {
    setState((prev) => ({
      ...prev,
      radarItems: prev.radarItems.map((r) => (r.id === item.id ? item : r)),
    }))
  }

  const handleDeleteRadarItem = (id: string) => {
    setState((prev) => ({
      ...prev,
      radarItems: prev.radarItems.filter((r) => r.id !== id),
    }))
  }

  const handleAddOfferToShoppingList = (offer: OfferItem) => {
    const newItem: ShoppingItem = {
      id: createId('shop_rad'),
      name: offer.title,
      normalizedKey: offer.normalizedKey,
      amount: offer.packageSize,
      unit: offer.packageUnit,
      displayQuantity:
        offer.packageUnit === 'Stück' ? '1x' : formatAmount(offer.packageSize, offer.packageUnit),
      packagesToBuy: 1,
      packageInfo: offer.unitText,
      category: offer.category,
      market: offer.market,
      estimatedPrice: offer.price,
      regularPrice: offer.regularPrice,
      isOffer: true,
      offerTitle: offer.title,
      offerSavings: Math.max(0, Math.round((offer.regularPrice - offer.price) * 100) / 100),
      checked: false,
      source: 'radar',
    }
    setState((prev) => ({
      ...prev,
      shoppingList: {
        ...prev.shoppingList,
        items: [newItem, ...prev.shoppingList.items],
      },
    }))
    showToast(`„${offer.title}“ auf die Einkaufsliste gesetzt!`, 'success')
  }

  // ==================== LEFTOVERS HANDLERS ====================
  const handleAddLeftover = (item: LeftoverItem) => {
    setState((prev) => ({ ...prev, leftovers: [item, ...prev.leftovers] }))
  }

  const handleUpdateLeftover = (item: LeftoverItem) => {
    setState((prev) => ({
      ...prev,
      leftovers: prev.leftovers.map((l) => (l.id === item.id ? item : l)),
    }))
  }

  const handleDeleteLeftover = (id: string) => {
    setState((prev) => ({
      ...prev,
      leftovers: prev.leftovers.filter((l) => l.id !== id),
    }))
  }

  // ==================== SETTINGS HANDLERS ====================
  const handleUpdateSettings = (settings: AppSettings) => {
    setState((prev) => ({ ...prev, settings }))
  }

  const handleResetDemoData = () => {
    const fresh = resetToDemoState({
      geminiApiKey: state.settings.geminiApiKey,
      geminiModel: state.settings.geminiModel,
      availableGeminiModels: state.settings.availableGeminiModels,
      geminiModelsUpdatedAt: state.settings.geminiModelsUpdatedAt,
      radarNotificationsEnabled: state.settings.radarNotificationsEnabled,
    })
    setState(fresh)
    setPlannerStep(1)
    setActiveTab('planner')
    showToast('Demo-Daten wurden vollständig zurückgesetzt.', 'success')
  }

  const handleImportJson = (jsonText: string) => {
    try {
      const imported = importAppStateJson(jsonText, state.settings.geminiApiKey)
      setState(imported)
      setPlannerStep(1)
      showToast(
        `Backup wiederhergestellt: ${imported.recipes.length} Rezepte, ${imported.radarItems.length} Radar-Artikel, ${imported.leftovers.length} Reste.`,
        'success',
      )
    } catch {
      showToast('Ungültige JSON-Backup-Datei.', 'warning')
    }
  }

  // Live-Badges für BottomNav
  const openShoppingCount = useMemo(
    () => state.shoppingList.items.filter((i) => !i.checked).length,
    [state.shoppingList.items],
  )
  const radarHitCount = useMemo(
    () => findRadarMatches(state.radarItems, state.flyers).length,
    [state.radarItems, state.flyers],
  )

  return (
    <div className="min-h-app bg-[#f6f5f0] text-stone-900 dark:bg-[#101311] dark:text-stone-100">
      <Header
        activeTab={activeTab}
        theme={state.settings.theme}
        isDarkResolved={isDarkResolved}
        onToggleTheme={handleToggleTheme}
        onOpenSettings={() => handleOpenSettings()}
      />

      <main className="mx-auto max-w-md px-3.5 pt-3.5 pb-28">
        {activeTab === 'planner' && (
          <PlannerTab
            state={state}
            step={plannerStep}
            onChangeStep={setPlannerStep}
            onUpdateFlyer={handleUpdateFlyer}
            onDeleteOffer={handleDeleteOffer}
            onClearFlyer={handleClearFlyer}
            onAddManualOffer={handleAddManualOffer}
            onAddOfferToShoppingList={handleAddOfferToShoppingList}
            onUpdatePlannerConfig={handleUpdatePlannerConfig}
            onSetCurrentPlan={handleSetCurrentPlan}
            onUpsertAiDraft={handleUpsertAiDraft}
            onRateRecipe={handleRateRecipe}
            onSaveToStaples={handleSaveToStaples}
            onFinalizeShoppingList={handleFinalizeShoppingList}
            onOpenSettings={handleOpenSettings}
            onToast={showToast}
          />
        )}

        {activeTab === 'shopping' && (
          <ShoppingTab
            shoppingList={state.shoppingList}
            aisleOrder={state.settings.aisleOrder}
            onToggleItem={handleToggleShoppingItem}
            onDeleteItem={handleDeleteShoppingItem}
            onAddManualItem={handleAddManualShoppingItem}
            onClearChecked={handleClearCheckedShoppingItems}
            onGoToPlanner={() => setActiveTab('planner')}
            onToast={showToast}
          />
        )}

        {activeTab === 'recipes' && (
          <RecipesTab
            recipes={state.recipes}
            onAddRecipe={handleAddRecipe}
            onUpdateRecipe={handleUpdateRecipe}
            onDeleteRecipe={handleDeleteRecipe}
            onRateRecipe={handleRateRecipe}
            onPromoteToStaple={handleSaveToStaples}
            onMarkCookedToday={handleMarkCookedToday}
            onToast={showToast}
          />
        )}

        {activeTab === 'radar' && (
          <RadarTab
            radarItems={state.radarItems}
            flyers={state.flyers}
            shoppingItems={state.shoppingList.items}
            onAddRadarItem={handleAddRadarItem}
            onUpdateRadarItem={handleUpdateRadarItem}
            onDeleteRadarItem={handleDeleteRadarItem}
            onAddOfferToShoppingList={handleAddOfferToShoppingList}
            onToast={showToast}
          />
        )}

        {activeTab === 'leftovers' && (
          <LeftoversTab
            leftovers={state.leftovers}
            onAddLeftover={handleAddLeftover}
            onUpdateLeftover={handleUpdateLeftover}
            onDeleteLeftover={handleDeleteLeftover}
            onToast={showToast}
          />
        )}
      </main>

      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />

      <BottomNav
        activeTab={activeTab}
        onChangeTab={setActiveTab}
        badges={{
          shopping: openShoppingCount,
          radar: radarHitCount,
          leftovers: state.leftovers.length,
        }}
      />

      <SettingsModal
        open={settingsOpen}
        state={state}
        autoReloadModelsToken={settingsReloadModelsToken}
        onClose={() => setSettingsOpen(false)}
        onUpdateSettings={handleUpdateSettings}
        onResetDemoData={handleResetDemoData}
        onImportJson={handleImportJson}
        onToast={showToast}
      />
    </div>
  )
}
