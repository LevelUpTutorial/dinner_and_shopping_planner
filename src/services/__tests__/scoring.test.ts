import { describe, expect, it } from 'vitest'
import { createDemoAppState } from '../../data/demoData'
import {
  applyRecipeRating,
  buildMarketComparisons,
  findRadarMatches,
  generateMealPlan,
  getActiveFlyerSummariesForDate,
  getActiveOffersByMarket,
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
        cookingDates: ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31'],
        shoppingDate: '2026-12-28',
        servings: 3,
        vegetarianOnly: true,
        selectedTags: [],
      },
      discoverySlotsPerPlan: 1,
      todayIso: today,
    })

    expect(plan).toHaveLength(4)
    expect(plan.map((d) => d.date)).toEqual([
      '2026-12-28',
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
    ])

    const pickedRecipes = plan.map((d) => state.recipes.find((r) => r.id === d.recipeId)!)
    // Keine gesperrten Gerichte (rec_06 vor 2 Tagen gekocht, rec_13 vor 5 Tagen gekocht -> am 31.12. Tag 8 wäre rec_13 frei, aber mit -60 Malus nicht gewählt)
    expect(pickedRecipes.some((r) => r.id === 'rec_06')).toBe(false)
    // Alle vegetarisch
    expect(pickedRecipes.every((r) => r.isVegetarian)).toBe(true)
    // Mindestens 1 Variation oder Entdeckung
    expect(pickedRecipes.some((r) => r.kind === 'variation' || r.kind === 'discovery')).toBe(true)
    // Nutzt vorhandene Demo-Reste (Schmand oder Frühlingszwiebeln)
    expect(plan.some((d) => d.matchedLeftovers.length > 0)).toBe(true)
  })

  it('supports non-contiguous cooking dates and evaluates rotation against each concrete cooking date', () => {
    const state = createDemoAppState(today)
    // Isoliertes Rezept, das am 2026-12-26 gekocht wurde:
    // - Am 2027-01-02 (7 Tage später): hart gesperrt
    // - Am 2027-01-03 (8 Tage später): entsperrt mit -60 Malus
    const singleRecipe = {
      ...state.recipes.find((r) => r.id === 'rec_06')!,
      lastCookedDate: '2026-12-26',
    }

    const lockedPlan = generateMealPlan({
      recipes: [singleRecipe],
      flyers: state.flyers,
      leftovers: [],
      preferences: state.preferences,
      config: {
        days: 1,
        cookingDates: ['2027-01-02'],
        shoppingDate: '2027-01-01',
        servings: 2,
        vegetarianOnly: true,
        selectedTags: [],
      },
      discoverySlotsPerPlan: 0,
      todayIso: today,
    })
    expect(lockedPlan).toHaveLength(0)

    const unlockedPlan = generateMealPlan({
      recipes: [singleRecipe],
      flyers: state.flyers,
      leftovers: [],
      preferences: state.preferences,
      config: {
        days: 1,
        cookingDates: ['2027-01-03'],
        shoppingDate: '2027-01-02',
        servings: 2,
        vegetarianOnly: true,
        selectedTags: [],
      },
      discoverySlotsPerPlan: 0,
      todayIso: today,
    })
    expect(unlockedPlan).toHaveLength(1)
    expect(unlockedPlan[0].date).toBe('2027-01-03')
    expect(unlockedPlan[0].score.rotationPenalty).toBe(60)
  })

  it('suggests a non-duplicate alternative when swapping a single day and preserves its date', () => {
    const state = createDemoAppState(today)
    const config = {
      ...state.plannerConfig,
      days: 3,
      cookingDates: ['2026-12-28', '2026-12-30', '2027-01-01'],
      shoppingDate: '2026-12-28',
    }
    const plan = generateMealPlan({
      recipes: state.recipes,
      flyers: state.flyers,
      leftovers: state.leftovers,
      preferences: state.preferences,
      config,
      discoverySlotsPerPlan: 1,
      todayIso: today,
    })

    const originalId = plan[1].recipeId
    const replacement = suggestReplacementForDay({
      dayIndex: 1,
      currentPlan: plan,
      excludedRecipeIds: [originalId],
      recipes: state.recipes,
      flyers: state.flyers,
      leftovers: state.leftovers,
      preferences: state.preferences,
      config,
      todayIso: today,
    })

    expect(replacement).not.toBeNull()
    expect(replacement!.date).toBe('2026-12-30')
    expect(replacement!.recipeId).not.toBe(originalId)
    expect([plan[0].recipeId, plan[2].recipeId]).not.toContain(replacement!.recipeId)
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

describe('exact shoppingDate offer matching & buildMarketComparisons', () => {
  const today = '2026-12-28'

  it('only treats offers as active when validFrom <= shoppingDate <= validTo', () => {
    const state = createDemoAppState(today)
    // Demo-Prospekte sind gültig von 2026-12-27 (today - 1) bis 2027-01-02 (today + 5)
    expect(getActiveOffersByMarket(state.flyers, ['aldi_sued', 'lidl'], '2026-12-26')).toHaveLength(
      0,
    )
    expect(
      getActiveOffersByMarket(state.flyers, ['aldi_sued', 'lidl'], '2026-12-27').length,
    ).toBeGreaterThan(0)
    expect(
      getActiveOffersByMarket(state.flyers, ['aldi_sued', 'lidl'], '2027-01-02').length,
    ).toBeGreaterThan(0)
    expect(getActiveOffersByMarket(state.flyers, ['aldi_sued', 'lidl'], '2027-01-03')).toHaveLength(
      0,
    )

    expect(
      getActiveFlyerSummariesForDate(state.flyers, ['aldi_sued', 'lidl'], '2026-12-28'),
    ).toHaveLength(2)
    expect(
      getActiveFlyerSummariesForDate(state.flyers, ['aldi_sued', 'lidl'], '2027-01-04'),
    ).toHaveLength(0)
  })

  it('compares Aldi Süd, Lidl, and Combined using shoppingDateIso and falls back to regular prices outside flyer range', () => {
    const state = createDemoAppState(today)
    const plan = generateMealPlan({
      recipes: state.recipes,
      flyers: state.flyers,
      leftovers: state.leftovers,
      preferences: state.preferences,
      config: {
        days: 4,
        cookingDates: ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31'],
        shoppingDate: '2026-12-28',
        servings: 3,
        vegetarianOnly: true,
        selectedTags: [],
      },
      discoverySlotsPerPlan: 1,
      todayIso: today,
    })

    const comparisonInRange = buildMarketComparisons({
      plan,
      recipes: state.recipes,
      servings: 3,
      leftovers: state.leftovers,
      flyers: state.flyers,
      shoppingDateIso: '2026-12-28',
    })

    expect(comparisonInRange.combined.totalPrice).toBeLessThanOrEqual(
      comparisonInRange.aldiOnly.totalPrice,
    )
    expect(comparisonInRange.combined.totalPrice).toBeLessThanOrEqual(
      comparisonInRange.lidlOnly.totalPrice,
    )
    expect(comparisonInRange.combined.offerHitCount).toBeGreaterThan(0)
    expect(comparisonInRange.combined.deductedLeftovers.length).toBeGreaterThan(0)

    const comparisonOutOfRange = buildMarketComparisons({
      plan,
      recipes: state.recipes,
      servings: 3,
      leftovers: state.leftovers,
      flyers: state.flyers,
      shoppingDateIso: '2027-01-10',
    })
    expect(comparisonOutOfRange.combined.offerHitCount).toBe(0)
    expect(comparisonOutOfRange.combined.totalSavings).toBe(0)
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
