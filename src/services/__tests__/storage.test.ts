import { beforeEach, describe, expect, it } from 'vitest'
import { createDemoAppState } from '../../data/demoData'
import { exportAppStateJson, importAppStateJson, resetToDemoState } from '../storage'

function createMockLocalStorage() {
  const store = new Map<string, string>()
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value)
    },
    removeItem: (key: string) => {
      store.delete(key)
    },
    clear: () => {
      store.clear()
    },
  }
}

describe('storage Gemini dynamic model persistence & migration', () => {
  beforeEach(() => {
    const localStorageMock = createMockLocalStorage()
    Object.defineProperty(globalThis, 'window', {
      value: { localStorage: localStorageMock },
      configurable: true,
      writable: true,
    })
  })

  it('migrates legacy v2 backups and preserves dynamic model IDs without models/ prefix', () => {
    const legacyState = createDemoAppState('2026-12-28')
    const legacyRaw = {
      ...legacyState,
      version: 2,
      settings: {
        theme: 'dark',
        discoverySlotsPerPlan: 1,
        aisleOrder: legacyState.settings.aisleOrder,
        geminiApiKey: '',
        geminiModel: 'models/gemini-3-flash-preview',
        radarNotificationsEnabled: false,
      },
    }

    const hydrated = importAppStateJson(JSON.stringify(legacyRaw), 'AIzaLocalSecretKey99')

    expect(hydrated.version).toBe(4)
    expect(hydrated.settings.geminiModel).toBe('gemini-3-flash-preview')
    expect(hydrated.settings.availableGeminiModels).toEqual([])
    expect(hydrated.settings.geminiModelsUpdatedAt).toBeNull()
    expect(hydrated.settings.geminiApiKey).toBe('AIzaLocalSecretKey99')
    expect(hydrated.plannerConfig.cookingDates).toHaveLength(4)
    expect(hydrated.plannerConfig.shoppingDate).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })

  it('exports and re-imports dynamically fetched model lists and concrete planner/shopping dates while stripping API key by default', () => {
    const state = createDemoAppState('2026-12-28')
    state.settings.geminiApiKey = 'AIzaSuperSecretKey123'
    state.settings.geminiModel = 'gemini-flash-latest'
    state.settings.availableGeminiModels = [
      { id: 'gemini-flash-latest', displayName: 'Gemini Flash Latest' },
      { id: 'gemini-2.5-flash', displayName: 'Gemini 2.5 Flash' },
    ]
    state.settings.geminiModelsUpdatedAt = '2026-12-28T17:00:00.000Z'
    state.plannerConfig.cookingDates = ['2027-01-05', '2027-01-06', '2027-01-08']
    state.plannerConfig.days = 3
    state.plannerConfig.shoppingDate = '2027-01-04'
    state.shoppingList.shoppingDate = '2027-01-04'
    state.shoppingList.cookingDates = ['2027-01-05', '2027-01-06', '2027-01-08']

    const exported = exportAppStateJson(state)
    expect(exported).not.toContain('AIzaSuperSecretKey123')

    const reimported = importAppStateJson(exported)
    expect(reimported.settings.geminiApiKey).toBe('')
    expect(reimported.settings.geminiModel).toBe('gemini-flash-latest')
    expect(reimported.settings.availableGeminiModels).toEqual([
      { id: 'gemini-flash-latest', displayName: 'Gemini Flash Latest' },
      { id: 'gemini-2.5-flash', displayName: 'Gemini 2.5 Flash' },
    ])
    expect(reimported.settings.geminiModelsUpdatedAt).toBe('2026-12-28T17:00:00.000Z')
    expect(reimported.plannerConfig.cookingDates).toEqual([
      '2027-01-05',
      '2027-01-06',
      '2027-01-08',
    ])
    expect(reimported.plannerConfig.shoppingDate).toBe('2027-01-04')
    expect(reimported.shoppingList.shoppingDate).toBe('2027-01-04')
    expect(reimported.shoppingList.cookingDates).toEqual([
      '2027-01-05',
      '2027-01-06',
      '2027-01-08',
    ])
  })

  it('preserves availableGeminiModels on demo reset', () => {
    const fresh = resetToDemoState({
      geminiApiKey: 'AIzaTestKey12345',
      geminiModel: 'gemini-2.5-flash',
      availableGeminiModels: [{ id: 'gemini-2.5-flash', displayName: 'Gemini 2.5 Flash' }],
      geminiModelsUpdatedAt: '2026-12-28T17:00:00.000Z',
      radarNotificationsEnabled: true,
    })

    expect(fresh.settings.geminiModel).toBe('gemini-2.5-flash')
    expect(fresh.settings.availableGeminiModels).toHaveLength(1)
    expect(fresh.settings.geminiModelsUpdatedAt).toBe('2026-12-28T17:00:00.000Z')
  })
})
