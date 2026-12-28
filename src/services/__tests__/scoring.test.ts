import { describe, expect, it } from 'vitest'
import { createDemoAppState } from '../../data/demoData'
import {
  applyRecipeRating,
  buildMarketComparisons,
  findRadarMatches,
  generateMealPlan,
  getRotationStatus,
  suggestReplacementForDay,
} from '../scoring'

describe('getRotationStatus', () => {
  const today = '2026-12-28'

  it('hard locks dishes cooked 0 to 7 days ago', () => {
    expect(getRotationStatus('2026-12-28', today)).toMatchObject({
      status: 'locked',
      daysUntilUnlocked: 8,
    })
    expect(getRotationStatus('2026-12-21', today)).toMatchObject({
      status: 'locked',
      daysUntilUnlocked: 1,
    })
  })

  it('applies linear decaying penalty from day 8 (-60) through day 14 (-30) to day 21 (0)', () => {
    expect(getRotationStatus('2026-12-20', today)).toMatchObject({
      status: 'penalty',
      penaltyPoints: 60,
    })
    expect(getRotationStatus('2026-12-14', today)).toMatchObject({
      status: 'penalty',
      penaltyPoints: 30,
    })
    expect(getRotationStatus('2026-12-07', today)).toMatchObject({
      status: 'ready',
      penaltyPoints: 0,
    })
  })
})

describe('generateMealPlan & suggestReplacementForDay', () => {
  const today = '2026-12-28'

  it('respects 7-day hard lock, vegetarian filter, and mixes staples with discovery/variation', () => {
    const state = createDemoAppState(today)
    const plan = generateMealPlan({
      recipes: state.recipes,
      flyers: state.flyers,
      leftovers: state.leftovers,
      preferences: state.preferences,
      config: {
        days: 4,
        servings: 3,
        vegetarianOnly: true,
        selectedTags: [],
      },
      discoverySlotsPerPlan: 1,
      todayIso: today,
    })

    expect(plan).toHaveLength(4)

    const pickedRecipes = plan.map((d) => state.recipes.find((r) => r.id === d.recipeId)!)
    // Keine gesperrten Gerichte (rec_06 und rec_13 wurden vor 2 bzw. 5 Tagen gekocht)
    expect(pickedRecipes.some((r) => r.id === 'rec_06' || r.id === 'rec_13')).toBe(false)
    // Alle vegetarisch
    expect(pickedRecipes.every((r) => r.isVegetarian)).toBe(true)
    // Mindestens 1 Variation oder Entdeckung
    expect(pickedRecipes.some((r) => r.kind === 'variation' || r.kind === 'discovery')).toBe(true)
    // Nutzt vorhandene Demo-Reste (Schmand oder Frühlingszwiebeln)
    expect(plan.some((d) => d.matchedLeftovers.length > 0)).toBe(true)
  })

  it('suggests a non-duplicate alternative when swapping a single day', () => {
    const state = createDemoAppState(today)
    const plan = generateMealPlan({
      recipes: state.recipes,
      flyers: state.flyers,
      leftovers: state.leftovers,
      preferences: state.preferences,
      config: state.plannerConfig,
      discoverySlotsPerPlan: 1,
      todayIso: today,
    })

    const originalId = plan[0].recipeId
    const replacement = suggestReplacementForDay({
      dayIndex: 0,
      currentPlan: plan,
      excludedRecipeIds: [originalId],
      recipes: state.recipes,
      flyers: state.flyers,
      leftovers: state.leftovers,
      preferences: state.preferences,
      config: state.plannerConfig,
      todayIso: today,
    })

    expect(replacement).not.toBeNull()
    expect(replacement!.recipeId).not.toBe(originalId)
    expect(plan.slice(1).map((d) => d.recipeId)).not.toContain(replacement!.recipeId)
  })

  it('updates preference profile when rating recipes up or down', () => {
    const state = createDemoAppState(today)
    const recipe = state.recipes.find((r) => r.id === 'rec_03')!
    const { updatedRecipe, updatedPreferences } = applyRecipeRating(
      recipe,
      'up',
      state.preferences,
    )
    expect(updatedRecipe.rating).toBe('up')
    expect(updatedPreferences.tagScores['One-Pot']).toBeGreaterThan(0)
    expect(updatedPreferences.ingredientScores['kartoffeln']).toBeGreaterThan(0)
  })
})

describe('buildMarketComparisons & findRadarMatches', () => {
  const today = '2026-12-28'

  it('compares Aldi Süd, Lidl, and Combined and deducts existing leftovers', () => {
    const state = createDemoAppState(today)
    const plan = generateMealPlan({
      recipes: state.recipes,
      flyers: state.flyers,
      leftovers: state.leftovers,
      preferences: state.preferences,
      config: {
        days: 4,
        servings: 3,
        vegetarianOnly: true,
        selectedTags: [],
      },
      discoverySlotsPerPlan: 1,
      todayIso: today,
    })

    const comparison = buildMarketComparisons({
      plan,
      recipes: state.recipes,
      servings: 3,
      leftovers: state.leftovers,
      flyers: state.flyers,
      todayIso: today,
    })

    expect(comparison.combined.totalPrice).toBeLessThanOrEqual(comparison.aldiOnly.totalPrice)
    expect(comparison.combined.totalPrice).toBeLessThanOrEqual(comparison.lidlOnly.totalPrice)
    expect(comparison.combined.deductedLeftovers.length).toBeGreaterThan(0)
    expect(comparison.combined.items.length).toBeGreaterThan(0)
  })

  it('matches demo radar items against Kaufland, Lidl, and Netto offers', () => {
    const state = createDemoAppState(today)
    const matches = findRadarMatches(state.radarItems, state.flyers, today)
    expect(matches.length).toBeGreaterThanOrEqual(3)
    expect(matches.some((m) => m.radarItem.name === 'Nutella' && m.offer.market === 'kaufland')).toBe(
      true,
    )
    expect(matches.some((m) => m.radarItem.name === 'Olivenöl' && m.offer.market === 'lidl')).toBe(
      true,
    )
    expect(matches.some((m) => m.radarItem.name === 'Kaffee' && m.offer.market === 'netto')).toBe(
      true,
    )
  })
})
