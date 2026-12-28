import { DEFAULT_AISLE_ORDER } from '../constants/markets'
import { createDemoAppState } from '../data/demoData'
import type { AppState, GeminiModelId, GeminiModelOption, SupermarketId } from '../types'
import { toIsoDate } from '../utils/dateAndFormat'

const STORAGE_KEY = 'smart_kochplaner_state_v1'
const CURRENT_VERSION = 3
const DEFAULT_FALLBACK_MODEL: GeminiModelId = 'gemini-flash-latest'

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function normalizeModelId(raw: unknown): string {
  if (typeof raw !== 'string') return ''
  return raw.trim().replace(/^models\//i, '').trim()
}

function sanitizeAvailableModels(raw: unknown): GeminiModelOption[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const result: GeminiModelOption[] = []

  for (const item of raw) {
    if (!isObject(item)) continue
    const id = normalizeModelId(item.id)
    if (!id || seen.has(id)) continue
    seen.add(id)
    const displayName =
      typeof item.displayName === 'string' && item.displayName.trim()
        ? item.displayName.trim()
        : id
    const description =
      typeof item.description === 'string' && item.description.trim()
        ? item.description.trim()
        : undefined
    result.push(description ? { id, displayName, description } : { id, displayName })
  }

  return result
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

  const availableGeminiModels = sanitizeAvailableModels(parsed.settings?.availableGeminiModels)
  const incomingModel = normalizeModelId(parsed.settings?.geminiModel)
  const geminiModel: GeminiModelId =
    incomingModel || availableGeminiModels[0]?.id || DEFAULT_FALLBACK_MODEL

  const geminiModelsUpdatedAt =
    typeof parsed.settings?.geminiModelsUpdatedAt === 'string' &&
    parsed.settings.geminiModelsUpdatedAt.trim()
      ? parsed.settings.geminiModelsUpdatedAt.trim()
      : null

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
      availableGeminiModels,
      geminiModelsUpdatedAt,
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
  availableGeminiModels?: GeminiModelOption[]
  geminiModelsUpdatedAt?: string | null
  radarNotificationsEnabled: boolean
}): AppState {
  const fresh = createDemoAppState(toIsoDate())
  if (preserveGeminiConfig) {
    fresh.settings = {
      ...fresh.settings,
      geminiApiKey: preserveGeminiConfig.geminiApiKey,
      geminiModel: preserveGeminiConfig.geminiModel,
      availableGeminiModels: preserveGeminiConfig.availableGeminiModels ?? [],
      geminiModelsUpdatedAt: preserveGeminiConfig.geminiModelsUpdatedAt ?? null,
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
