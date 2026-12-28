import { DEFAULT_AISLE_ORDER } from '../constants/markets'
import { createDemoAppState } from '../data/demoData'
import type { AppState, GeminiModelId, SupermarketId } from '../types'
import { toIsoDate } from '../utils/dateAndFormat'

const STORAGE_KEY = 'smart_kochplaner_state_v1'
const CURRENT_VERSION = 2

const VALID_GEMINI_MODELS = new Set<GeminiModelId>([
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-2.5-pro',
  'gemini-2.0-flash',
])

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function hydrateState(raw: unknown, preserveApiKey?: string): AppState {
  const fallback = createDemoAppState(toIsoDate())
  if (!isObject(raw)) return fallback

  const parsed = raw as Partial<AppState> & {
    settings?: Partial<AppState['settings']> & { geminiApiKeyPlaceholder?: string }
  }

  const flyers = { ...fallback.flyers }
  if (parsed.flyers && isObject(parsed.flyers)) {
    const markets: SupermarketId[] = ['aldi_sued', 'lidl', 'kaufland', 'netto']
    for (const market of markets) {
      const incoming = parsed.flyers[market]
      if (incoming && Array.isArray(incoming.offers)) {
        flyers[market] = incoming
      }
    }
  }

  const aisleOrder =
    parsed.settings?.aisleOrder && parsed.settings.aisleOrder.length === DEFAULT_AISLE_ORDER.length
      ? parsed.settings.aisleOrder
      : [...DEFAULT_AISLE_ORDER]

  const incomingKey =
    parsed.settings?.geminiApiKey ?? parsed.settings?.geminiApiKeyPlaceholder ?? ''
  const finalApiKey = incomingKey.trim() || preserveApiKey?.trim() || ''

  const incomingModel = parsed.settings?.geminiModel
  const geminiModel: GeminiModelId =
    incomingModel && VALID_GEMINI_MODELS.has(incomingModel)
      ? incomingModel
      : 'gemini-2.5-flash'

  return {
    version: CURRENT_VERSION,
    recipes:
      Array.isArray(parsed.recipes) && parsed.recipes.length > 0
        ? parsed.recipes
        : fallback.recipes,
    aiDraftRecipes: Array.isArray(parsed.aiDraftRecipes) ? parsed.aiDraftRecipes : [],
    flyers,
    leftovers: Array.isArray(parsed.leftovers) ? parsed.leftovers : fallback.leftovers,
    radarItems: Array.isArray(parsed.radarItems) ? parsed.radarItems : fallback.radarItems,
    preferences: parsed.preferences
      ? {
          tagScores: parsed.preferences.tagScores ?? {},
          ingredientScores: parsed.preferences.ingredientScores ?? {},
        }
      : fallback.preferences,
    cookingHistory: Array.isArray(parsed.cookingHistory)
      ? parsed.cookingHistory
      : fallback.cookingHistory,
    plannerConfig: parsed.plannerConfig
      ? {
          days: Math.min(7, Math.max(1, Number(parsed.plannerConfig.days) || 4)),
          servings: Math.min(10, Math.max(1, Number(parsed.plannerConfig.servings) || 3)),
          vegetarianOnly:
            typeof parsed.plannerConfig.vegetarianOnly === 'boolean'
              ? parsed.plannerConfig.vegetarianOnly
              : true,
          selectedTags: Array.isArray(parsed.plannerConfig.selectedTags)
            ? parsed.plannerConfig.selectedTags
            : [],
        }
      : fallback.plannerConfig,
    currentPlan: Array.isArray(parsed.currentPlan) ? parsed.currentPlan : [],
    shoppingList: parsed.shoppingList
      ? {
          ...fallback.shoppingList,
          ...parsed.shoppingList,
          items: Array.isArray(parsed.shoppingList.items) ? parsed.shoppingList.items : [],
          plannedRecipeIds: Array.isArray(parsed.shoppingList.plannedRecipeIds)
            ? parsed.shoppingList.plannedRecipeIds
            : [],
        }
      : fallback.shoppingList,
    settings: {
      theme: parsed.settings?.theme ?? 'system',
      discoverySlotsPerPlan:
        typeof parsed.settings?.discoverySlotsPerPlan === 'number'
          ? Math.min(2, Math.max(0, parsed.settings.discoverySlotsPerPlan))
          : 1,
      aisleOrder,
      geminiApiKey: finalApiKey,
      geminiModel,
      radarNotificationsEnabled: Boolean(parsed.settings?.radarNotificationsEnabled),
    },
  }
}

export function loadAppState(): AppState {
  try {
    const serialized = window.localStorage.getItem(STORAGE_KEY)
    if (!serialized) {
      const demo = createDemoAppState(toIsoDate())
      saveAppState(demo)
      return demo
    }
    const parsed = JSON.parse(serialized)
    return hydrateState(parsed)
  } catch {
    return createDemoAppState(toIsoDate())
  }
}

export function saveAppState(state: AppState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch (err) {
    console.warn('Konnte Zustand nicht in localStorage speichern:', err)
  }
}

export function resetToDemoState(preserveGeminiConfig?: {
  geminiApiKey: string
  geminiModel: GeminiModelId
  radarNotificationsEnabled: boolean
}): AppState {
  const fresh = createDemoAppState(toIsoDate())
  if (preserveGeminiConfig) {
    fresh.settings = {
      ...fresh.settings,
      geminiApiKey: preserveGeminiConfig.geminiApiKey,
      geminiModel: preserveGeminiConfig.geminiModel,
      radarNotificationsEnabled: preserveGeminiConfig.radarNotificationsEnabled,
    }
  }
  saveAppState(fresh)
  return fresh
}

export interface BackupExportOptions {
  includeApiKey?: boolean
}

export function exportAppStateJson(
  state: AppState,
  options?: BackupExportOptions,
): string {
  const sanitized: AppState = {
    ...state,
    settings: {
      ...state.settings,
      geminiApiKey: options?.includeApiKey ? state.settings.geminiApiKey : '',
    },
  }
  return JSON.stringify(sanitized, null, 2)
}

export function importAppStateJson(
  jsonString: string,
  currentLocalApiKey?: string,
): AppState {
  const parsed: unknown = JSON.parse(jsonString)
  if (!isObject(parsed) || !Array.isArray(parsed.recipes)) {
    throw new Error('Ungültige Sicherungsdatei.')
  }
  const hydrated = hydrateState(parsed, currentLocalApiKey)
  saveAppState(hydrated)
  return hydrated
}
