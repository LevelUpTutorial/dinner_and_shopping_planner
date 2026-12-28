import { PRIMARY_MARKETS } from '../constants/markets'
import type {
  AisleCategoryId,
  LeftoverItem,
  MarketComparisonOption,
  MarketFlyerState,
  MatchedLeftoverBadge,
  MatchedOfferBadge,
  OfferItem,
  PlannedDay,
  PlannerConfig,
  PreferenceProfile,
  PrimaryMarketId,
  ProjectedLeftover,
  RadarItem,
  RadarMatch,
  RatingValue,
  Recipe,
  RecipeIngredient,
  ScoreBreakdown,
  ShoppingItem,
  SupermarketId,
} from '../types'
import {
  addDaysIso,
  createId,
  daysBetweenIso,
  formatAmount,
  formatWeekdayDate,
  getDefaultCookingDates,
  getDefaultShoppingDate,
  isDateWithinRange,
  isValidIsoDate,
  normalizeKey,
  sortUniqueIsoDates,
  toIsoDate,
} from '../utils/dateAndFormat'

export interface RotationStatus {
  status: 'locked' | 'penalty' | 'ready'
  daysSinceCooked: number | null
  daysUntilUnlocked: number
  penaltyPoints: number
  label: string
}

/**
 * Deterministische Rotations-Regel:
 * - 0 bis 7 Tage seit letztem Kochen: hart gesperrt
 * - Tag 8 bis 20: linear abklingender Malus (Tag 8: -60 Pkt, Tag 14: -30 Pkt, ab Tag 21: 0 Pkt)
 */
export function getRotationStatus(
  lastCookedDate: string | null,
  todayIso: string = toIsoDate(),
): RotationStatus {
  if (!lastCookedDate) {
    return {
      status: 'ready',
      daysSinceCooked: null,
      daysUntilUnlocked: 0,
      penaltyPoints: 0,
      label: 'Bereit',
    }
  }

  const days = Math.max(0, daysBetweenIso(lastCookedDate, todayIso))

  if (days <= 7) {
    const remaining = 8 - days
    return {
      status: 'locked',
      daysSinceCooked: days,
      daysUntilUnlocked: remaining,
      penaltyPoints: 999,
      label: `Gesperrt noch ${remaining} ${remaining === 1 ? 'Tag' : 'Tage'}`,
    }
  }

  if (days < 21) {
    let penalty: number
    if (days <= 14) {
      // Exakt linear: Tag 8 => 60, Tag 14 => 30 (5 Pkt pro Tag)
      penalty = 60 - (days - 8) * 5
    } else {
      // Linear von Tag 14 (30) auf Tag 21 (0)
      penalty = Math.round((30 * (21 - days)) / 7)
    }
    return {
      status: 'penalty',
      daysSinceCooked: days,
      daysUntilUnlocked: 0,
      penaltyPoints: Math.max(0, penalty),
      label: `Malus aktiv (-${penalty} Pkt)`,
    }
  }

  return {
    status: 'ready',
    daysSinceCooked: days,
    daysUntilUnlocked: 0,
    penaltyPoints: 0,
    label: 'Bereit',
  }
}

export interface ActiveFlyerSummary {
  market: SupermarketId
  validFrom: string | null
  validUntil: string | null
  activeOfferCount: number
}

export function isOfferActiveOnDate(
  offer: OfferItem,
  targetIso: string = toIsoDate(),
  fallbackFlyer?: Pick<MarketFlyerState, 'validFrom' | 'validUntil'>,
): boolean {
  const from = offer.validFrom || fallbackFlyer?.validFrom
  const to = offer.validTo ?? offer.validUntil ?? fallbackFlyer?.validUntil
  return isDateWithinRange(targetIso, from, to)
}

export function getActiveOffersByMarket(
  flyers: Record<SupermarketId, MarketFlyerState>,
  markets: SupermarketId[] = ['aldi_sued', 'lidl', 'kaufland', 'netto'],
  referenceDateIso: string = toIsoDate(),
): OfferItem[] {
  const result: OfferItem[] = []
  for (const market of markets) {
    const flyer = flyers[market]
    if (!flyer || flyer.offers.length === 0) continue
    for (const offer of flyer.offers) {
      if (isOfferActiveOnDate(offer, referenceDateIso, flyer)) {
        result.push(offer)
      }
    }
  }
  return result
}

export function getActiveFlyerSummariesForDate(
  flyers: Record<SupermarketId, MarketFlyerState>,
  markets: SupermarketId[] = PRIMARY_MARKETS,
  referenceDateIso: string = toIsoDate(),
): ActiveFlyerSummary[] {
  const summaries: ActiveFlyerSummary[] = []
  for (const market of markets) {
    const flyer = flyers[market]
    if (!flyer || flyer.offers.length === 0) continue
    const matchingOffers = flyer.offers.filter((offer) =>
      isOfferActiveOnDate(offer, referenceDateIso, flyer),
    )
    if (matchingOffers.length === 0) continue

    const validFrom = flyer.validFrom ?? matchingOffers[0]?.validFrom ?? null
    const validUntil =
      flyer.validUntil ?? matchingOffers[0]?.validTo ?? matchingOffers[0]?.validUntil ?? null

    summaries.push({
      market,
      validFrom,
      validUntil,
      activeOfferCount: matchingOffers.length,
    })
  }
  return summaries
}

function findBestOfferForIngredient(
  ingredient: RecipeIngredient,
  offers: OfferItem[],
): OfferItem | null {
  const matching = offers.filter(
    (offer) =>
      offer.normalizedKey === ingredient.normalizedKey ||
      offer.keywords.some((kw) => normalizeKey(kw) === ingredient.normalizedKey),
  )
  if (matching.length === 0) return null
  return matching.reduce((best, curr) => (curr.price < best.price ? curr : best))
}

function scaledAmount(ingredient: RecipeIngredient, baseServings: number, targetServings: number): number {
  const ratio = targetServings / Math.max(1, baseServings)
  const raw = ingredient.amount * ratio
  if (ingredient.unit === 'g' || ingredient.unit === 'ml') {
    return Math.max(10, Math.round(raw / 5) * 5)
  }
  return Math.max(0.25, Math.round(raw * 4) / 4)
}

interface PackagePoolEntry {
  remainingAmount: number
  unit: string
  fromDayLabel: string
  ingredientName: string
}

export interface EvaluatedRecipe {
  recipe: Recipe
  score: ScoreBreakdown
  estimatedCost: number
  estimatedSavings: number
  matchedOffers: MatchedOfferBadge[]
  matchedLeftovers: MatchedLeftoverBadge[]
  synergyNotes: string[]
  newOpenPackages: Record<string, PackagePoolEntry>
}

export function evaluateRecipeForPlan(
  recipe: Recipe,
  options: {
    servings: number
    activePrimaryOffers: OfferItem[]
    availableLeftovers: LeftoverItem[]
    preferences: PreferenceProfile
    openPackagePool: Record<string, PackagePoolEntry>
    dayLabel: string
    todayIso?: string
  },
): EvaluatedRecipe {
  const todayIso = options.todayIso ?? toIsoDate()
  const rotation = getRotationStatus(recipe.lastCookedDate, todayIso)

  const base = 50
  let offerBonus = 0
  let leftoverBonus = 0
  let synergyBonus = 0
  let estimatedCost = 0
  let estimatedSavings = 0

  const matchedOffers: MatchedOfferBadge[] = []
  const matchedLeftovers: MatchedLeftoverBadge[] = []
  const synergyNotes: string[] = []
  const newOpenPackages: Record<string, PackagePoolEntry> = {}

  for (const ingredient of recipe.ingredients) {
    const needed = scaledAmount(ingredient, recipe.baseServings, options.servings)
    let remainingNeed = needed

    // 1. Vorhandene Reste aus dem Tab "Reste" prüfen
    const leftover = options.availableLeftovers.find(
      (l) => l.normalizedKey === ingredient.normalizedKey && l.amount > 0 && l.unit === ingredient.unit,
    )
    if (leftover) {
      const used = Math.min(remainingNeed, leftover.amount)
      remainingNeed = Math.max(0, remainingNeed - used)
      leftoverBonus += 34
      matchedLeftovers.push({
        leftoverId: leftover.id,
        leftoverName: leftover.name,
        usedAmount: used,
        unit: leftover.unit,
      })
    }

    // 2. Bereits geöffnete Packungen aus anderen Tagen derselben Planung prüfen
    const openPkg = options.openPackagePool[ingredient.normalizedKey]
    if (remainingNeed > 0 && openPkg && openPkg.remainingAmount > 0 && openPkg.unit === ingredient.unit) {
      const usedFromOpen = Math.min(remainingNeed, openPkg.remainingAmount)
      remainingNeed = Math.max(0, remainingNeed - usedFromOpen)
      synergyBonus += 18
      synergyNotes.push(
        `Nutzt offenen Rest ${ingredient.name} (${formatAmount(usedFromOpen, ingredient.unit)}) aus ${openPkg.fromDayLabel}`,
      )
    }

    // 3. Preis & Angebot berechnen (auf Basis benötigter Packungen bzw. anteilig)
    const bestOffer = findBestOfferForIngredient(ingredient, options.activePrimaryOffers)
    const unitPackagePriceRegular = ingredient.regularPackagePrice
    const unitPackagePriceActual = bestOffer ? bestOffer.price : unitPackagePriceRegular

    if (remainingNeed > 0) {
      const pkgSize = Math.max(0.1, ingredient.standardPackageSize)
      const packagesNeeded = Math.ceil(remainingNeed / pkgSize)
      const regularForNeed = (remainingNeed / pkgSize) * unitPackagePriceRegular
      const actualForNeed = (remainingNeed / pkgSize) * unitPackagePriceActual

      estimatedCost += actualForNeed

      if (bestOffer && bestOffer.price < bestOffer.regularPrice) {
        const saving = Math.max(0, (bestOffer.regularPrice - bestOffer.price) * Math.max(1, remainingNeed / pkgSize))
        estimatedSavings += saving
        const isAnchor = ingredient.isAnchor || recipe.anchorIngredients.includes(ingredient.normalizedKey)
        offerBonus += isAnchor ? 22 : 12
        matchedOffers.push({
          ingredientName: ingredient.name,
          offerTitle: bestOffer.title,
          market: bestOffer.market,
          offerPrice: bestOffer.price,
          regularPrice: bestOffer.regularPrice,
          savings: Math.round(saving * 100) / 100,
        })
      } else {
        estimatedCost += Math.max(0, regularForNeed - actualForNeed)
      }

      // Prüfen ob durch diese Zutat ein angebrochener Packungsrest entsteht
      const totalBought = packagesNeeded * pkgSize
      const leftoverAfter = totalBought - remainingNeed
      if (ingredient.trackLeftover && leftoverAfter >= pkgSize * 0.15) {
        newOpenPackages[ingredient.normalizedKey] = {
          remainingAmount: Math.round(leftoverAfter * 100) / 100,
          unit: ingredient.standardPackageUnit,
          fromDayLabel: options.dayLabel,
          ingredientName: ingredient.name,
        }
      }
    } else if (bestOffer && bestOffer.price < bestOffer.regularPrice && !leftover) {
      // Synergie-Info bereits abgedeckt
    }
  }

  // 4. Präferenz-Score (Daumen auf Gericht, Tags, Anker-Zutaten)
  let preferenceScore = 0
  if (recipe.rating === 'up') preferenceScore += 18
  if (recipe.rating === 'down') preferenceScore -= 45

  for (const tag of recipe.tags) {
    preferenceScore += Math.round((options.preferences.tagScores[tag] ?? 0) * 0.6)
  }
  for (const anchor of recipe.anchorIngredients) {
    preferenceScore += Math.round((options.preferences.ingredientScores[anchor] ?? 0) * 0.8)
  }
  preferenceScore = Math.max(-55, Math.min(40, preferenceScore))

  const rotationPenalty = rotation.penaltyPoints
  const total = Math.round(
    base + offerBonus + leftoverBonus + preferenceScore + synergyBonus - rotationPenalty,
  )

  return {
    recipe,
    score: {
      base,
      offerBonus,
      leftoverBonus,
      preferenceScore,
      synergyBonus,
      rotationPenalty,
      total,
    },
    estimatedCost: Math.round(estimatedCost * 100) / 100,
    estimatedSavings: Math.round(estimatedSavings * 100) / 100,
    matchedOffers,
    matchedLeftovers,
    synergyNotes,
    newOpenPackages,
  }
}

function matchesPlannerFilters(recipe: Recipe, config: PlannerConfig): boolean {
  if (config.vegetarianOnly && !recipe.isVegetarian) {
    return false
  }
  if (config.selectedTags.length > 0) {
    const hasAll = config.selectedTags.every((tag) => {
      if (tag === '20 Min') {
        return recipe.prepTimeMin <= 20 || recipe.tags.includes('20 Min')
      }
      return recipe.tags.includes(tag)
    })
    if (!hasAll) return false
  }
  return true
}

function consumeLeftoversForSelection(
  pool: LeftoverItem[],
  matched: MatchedLeftoverBadge[],
): LeftoverItem[] {
  return pool
    .map((item) => {
      const hit = matched.find((m) => m.leftoverId === item.id)
      if (!hit) return item
      return {
        ...item,
        amount: Math.max(0, Math.round((item.amount - hit.usedAmount) * 100) / 100),
      }
    })
    .filter((item) => item.amount > 0.01)
}

function mergePackagePools(
  current: Record<string, PackagePoolEntry>,
  recipe: Recipe,
  servings: number,
  added: Record<string, PackagePoolEntry>,
): Record<string, PackagePoolEntry> {
  const next: Record<string, PackagePoolEntry> = { ...current }
  for (const ingredient of recipe.ingredients) {
    const existing = next[ingredient.normalizedKey]
    if (existing && existing.unit === ingredient.unit) {
      const needed = scaledAmount(ingredient, recipe.baseServings, servings)
      const remaining = existing.remainingAmount - needed
      if (remaining > 0.01) {
        next[ingredient.normalizedKey] = {
          ...existing,
          remainingAmount: Math.round(remaining * 100) / 100,
        }
      } else {
        delete next[ingredient.normalizedKey]
      }
    }
  }
  for (const [key, entry] of Object.entries(added)) {
    next[key] = entry
  }
  return next
}

export function resolveCookingDates(
  config: Pick<PlannerConfig, 'days' | 'cookingDates'>,
  fallbackStartIso: string = toIsoDate(),
): string[] {
  const valid = sortUniqueIsoDates(config.cookingDates ?? [])
  if (valid.length > 0) return valid
  return getDefaultCookingDates(config.days, fallbackStartIso)
}

export function resolveShoppingDate(
  config: Pick<PlannerConfig, 'days' | 'cookingDates' | 'shoppingDate'>,
  todayIso: string = toIsoDate(),
): string {
  if (isValidIsoDate(config.shoppingDate)) return config.shoppingDate
  const cookingDates = resolveCookingDates(config, todayIso)
  return getDefaultShoppingDate(cookingDates, todayIso)
}

export function generateMealPlan(params: {
  recipes: Recipe[]
  flyers: Record<SupermarketId, MarketFlyerState>
  leftovers: LeftoverItem[]
  preferences: PreferenceProfile
  config: PlannerConfig
  discoverySlotsPerPlan: number
  todayIso?: string
}): PlannedDay[] {
  const todayIso = params.todayIso ?? toIsoDate()
  const cookingDates = resolveCookingDates(params.config, todayIso)
  const shoppingDateIso = resolveShoppingDate(params.config, todayIso)
  const totalDays = cookingDates.length

  if (totalDays === 0) return []

  const activePrimaryOffers = getActiveOffersByMarket(
    params.flyers,
    PRIMARY_MARKETS,
    shoppingDateIso,
  )

  const maxDiscoverySlots =
    totalDays <= 1
      ? 0
      : Math.min(params.discoverySlotsPerPlan, Math.max(0, totalDays - 1))

  // Welche Tages-Indices sind für eine Variation/Entdeckung vorgesehen? (z. B. letzter Tag oder Tag 3)
  const discoveryDayIndices = new Set<number>()
  if (maxDiscoverySlots >= 1 && totalDays >= 2) {
    discoveryDayIndices.add(totalDays >= 3 ? 2 : totalDays - 1)
  }
  if (maxDiscoverySlots >= 2 && totalDays >= 4) {
    discoveryDayIndices.add(totalDays - 1)
  }

  const chosenIds = new Set<string>()
  const plan: PlannedDay[] = []
  let remainingLeftovers = params.leftovers.map((l) => ({ ...l }))
  let openPackagePool: Record<string, PackagePoolEntry> = {}

  for (let dayIndex = 0; dayIndex < totalDays; dayIndex++) {
    const cookDateIso = cookingDates[dayIndex]
    const dayLabel = formatWeekdayDate(cookDateIso, true)
    const wantDiscovery = discoveryDayIndices.has(dayIndex)

    // Exakte Rotationsprüfung gegen das geplante Kochdatum dieses Tages
    const strictCandidates = params.recipes.filter((recipe) => {
      if (chosenIds.has(recipe.id)) return false
      if (!matchesPlannerFilters(recipe, params.config)) return false
      return getRotationStatus(recipe.lastCookedDate, cookDateIso).status !== 'locked'
    })

    // Fallback: Falls Tag-Filter zu streng sind, Tag-Filter lockern (Vegetarisch + 7-Tage-Sperre am Kochtag bleiben respektiert)
    const available =
      strictCandidates.length > 0
        ? strictCandidates
        : params.recipes.filter((recipe) => {
            if (chosenIds.has(recipe.id)) return false
            if (params.config.vegetarianOnly && !recipe.isVegetarian) return false
            return getRotationStatus(recipe.lastCookedDate, cookDateIso).status !== 'locked'
          })

    if (available.length === 0) break

    const preferredSubset = wantDiscovery
      ? available.filter((r) => r.kind === 'variation' || r.kind === 'discovery')
      : available.filter((r) => r.kind === 'staple')

    const slotPool = preferredSubset.length > 0 ? preferredSubset : available

    const evaluated = slotPool
      .map((recipe) =>
        evaluateRecipeForPlan(recipe, {
          servings: params.config.servings,
          activePrimaryOffers,
          availableLeftovers: remainingLeftovers,
          preferences: params.preferences,
          openPackagePool,
          dayLabel,
          todayIso: cookDateIso,
        }),
      )
      .sort((a, b) => {
        if (b.score.total !== a.score.total) return b.score.total - a.score.total
        return a.recipe.id.localeCompare(b.recipe.id)
      })

    const winner = evaluated[0]
    chosenIds.add(winner.recipe.id)

    plan.push({
      dayIndex,
      date: cookDateIso,
      recipeId: winner.recipe.id,
      confirmed: false,
      score: winner.score,
      estimatedCost: winner.estimatedCost,
      estimatedSavings: winner.estimatedSavings,
      matchedOffers: winner.matchedOffers,
      matchedLeftovers: winner.matchedLeftovers,
      synergyNotes: winner.synergyNotes,
    })

    remainingLeftovers = consumeLeftoversForSelection(remainingLeftovers, winner.matchedLeftovers)
    openPackagePool = mergePackagePools(
      openPackagePool,
      winner.recipe,
      params.config.servings,
      winner.newOpenPackages,
    )
  }

  return plan
}

export function suggestReplacementForDay(params: {
  dayIndex: number
  currentPlan: PlannedDay[]
  excludedRecipeIds: string[]
  recipes: Recipe[]
  flyers: Record<SupermarketId, MarketFlyerState>
  leftovers: LeftoverItem[]
  preferences: PreferenceProfile
  config: PlannerConfig
  todayIso?: string
}): PlannedDay | null {
  const todayIso = params.todayIso ?? toIsoDate()
  const cookingDates = resolveCookingDates(params.config, todayIso)
  const shoppingDateIso = resolveShoppingDate(params.config, todayIso)
  const activePrimaryOffers = getActiveOffersByMarket(
    params.flyers,
    PRIMARY_MARKETS,
    shoppingDateIso,
  )

  const targetDay = params.currentPlan.find((d) => d.dayIndex === params.dayIndex)
  const targetCookDate =
    (targetDay && isValidIsoDate(targetDay.date) ? targetDay.date : null) ??
    cookingDates[params.dayIndex] ??
    addDaysIso(todayIso, params.dayIndex)

  const excluded = new Set(params.excludedRecipeIds)
  for (const day of params.currentPlan) {
    if (day.dayIndex !== params.dayIndex) {
      excluded.add(day.recipeId)
    }
  }

  // Berechne Reste- und Packungspool der anderen Tage, damit der Ersatz perfekt passt
  let remainingLeftovers = params.leftovers.map((l) => ({ ...l }))
  let openPackagePool: Record<string, PackagePoolEntry> = {}

  for (const day of params.currentPlan) {
    if (day.dayIndex === params.dayIndex) continue
    const rec = params.recipes.find((r) => r.id === day.recipeId)
    if (!rec) continue
    const otherDate = isValidIsoDate(day.date)
      ? day.date
      : (cookingDates[day.dayIndex] ?? addDaysIso(todayIso, day.dayIndex))
    const ev = evaluateRecipeForPlan(rec, {
      servings: params.config.servings,
      activePrimaryOffers,
      availableLeftovers: remainingLeftovers,
      preferences: params.preferences,
      openPackagePool,
      dayLabel: formatWeekdayDate(otherDate, true),
      todayIso: otherDate,
    })
    remainingLeftovers = consumeLeftoversForSelection(remainingLeftovers, ev.matchedLeftovers)
    openPackagePool = mergePackagePools(openPackagePool, rec, params.config.servings, ev.newOpenPackages)
  }

  let candidates = params.recipes.filter((recipe) => {
    if (excluded.has(recipe.id)) return false
    if (!matchesPlannerFilters(recipe, params.config)) return false
    return getRotationStatus(recipe.lastCookedDate, targetCookDate).status !== 'locked'
  })

  if (candidates.length === 0) {
    candidates = params.recipes.filter((recipe) => {
      if (excluded.has(recipe.id)) return false
      if (params.config.vegetarianOnly && !recipe.isVegetarian) return false
      return getRotationStatus(recipe.lastCookedDate, targetCookDate).status !== 'locked'
    })
  }

  if (candidates.length === 0) return null

  const evaluated = candidates
    .map((recipe) =>
      evaluateRecipeForPlan(recipe, {
        servings: params.config.servings,
        activePrimaryOffers,
        availableLeftovers: remainingLeftovers,
        preferences: params.preferences,
        openPackagePool,
        dayLabel: formatWeekdayDate(targetCookDate, true),
        todayIso: targetCookDate,
      }),
    )
    .sort((a, b) => b.score.total - a.score.total)

  const best = evaluated[0]
  return {
    dayIndex: params.dayIndex,
    date: targetCookDate,
    recipeId: best.recipe.id,
    confirmed: false,
    score: best.score,
    estimatedCost: best.estimatedCost,
    estimatedSavings: best.estimatedSavings,
    matchedOffers: best.matchedOffers,
    matchedLeftovers: best.matchedLeftovers,
    synergyNotes: best.synergyNotes,
  }
}

export function applyRecipeRating(
  recipe: Recipe,
  newRating: RatingValue,
  preferences: PreferenceProfile,
): { updatedRecipe: Recipe; updatedPreferences: PreferenceProfile } {
  const prevRating = recipe.rating
  const nextRating = prevRating === newRating ? null : newRating

  const scoreFor = (r: RatingValue) => (r === 'up' ? 1 : r === 'down' ? -1 : 0)
  const delta = scoreFor(nextRating) - scoreFor(prevRating)

  const tagScores = { ...preferences.tagScores }
  const ingredientScores = { ...preferences.ingredientScores }

  if (delta !== 0) {
    for (const tag of recipe.tags) {
      const current = tagScores[tag] ?? 0
      tagScores[tag] = Math.max(-20, Math.min(20, current + delta * 3))
    }
    for (const anchor of recipe.anchorIngredients) {
      const current = ingredientScores[anchor] ?? 0
      ingredientScores[anchor] = Math.max(-20, Math.min(20, current + delta * 4))
    }
  }

  return {
    updatedRecipe: { ...recipe, rating: nextRating },
    updatedPreferences: { tagScores, ingredientScores },
  }
}

interface AggregatedIngredient {
  normalizedKey: string
  name: string
  totalNeeded: number
  unit: string
  category: AisleCategoryId
  standardPackageSize: number
  standardPackageUnit: string
  regularPackagePrice: number
  trackLeftover: boolean
  recipeNames: string[]
}

function aggregatePlanIngredients(
  plan: PlannedDay[],
  recipes: Recipe[],
  servings: number,
): AggregatedIngredient[] {
  const map = new Map<string, AggregatedIngredient>()

  for (const day of plan) {
    const recipe = recipes.find((r) => r.id === day.recipeId)
    if (!recipe) continue

    for (const ingredient of recipe.ingredients) {
      const amount = scaledAmount(ingredient, recipe.baseServings, servings)
      const mapKey = `${ingredient.normalizedKey}__${ingredient.unit}`
      const existing = map.get(mapKey)
      if (existing) {
        existing.totalNeeded = Math.round((existing.totalNeeded + amount) * 100) / 100
        if (!existing.recipeNames.includes(recipe.name)) {
          existing.recipeNames.push(recipe.name)
        }
        existing.trackLeftover = existing.trackLeftover || Boolean(ingredient.trackLeftover)
      } else {
        map.set(mapKey, {
          normalizedKey: ingredient.normalizedKey,
          name: ingredient.name,
          totalNeeded: amount,
          unit: ingredient.unit,
          category: ingredient.category,
          standardPackageSize: ingredient.standardPackageSize,
          standardPackageUnit: ingredient.standardPackageUnit,
          regularPackagePrice: ingredient.regularPackagePrice,
          trackLeftover: Boolean(ingredient.trackLeftover),
          recipeNames: [recipe.name],
        })
      }
    }
  }

  return Array.from(map.values())
}

function buildShoppingOption(params: {
  strategy: 'aldi_sued' | 'lidl' | 'combined'
  label: string
  subtitle: string
  aggregated: AggregatedIngredient[]
  leftovers: LeftoverItem[]
  flyers: Record<SupermarketId, MarketFlyerState>
  todayIso: string
}): MarketComparisonOption {
  const allowedMarkets: PrimaryMarketId[] =
    params.strategy === 'combined' ? ['aldi_sued', 'lidl'] : [params.strategy]
  const activeOffers = getActiveOffersByMarket(params.flyers, allowedMarkets, params.todayIso)

  const items: ShoppingItem[] = []
  const projectedLeftovers: ProjectedLeftover[] = []
  const deductedLeftovers: MarketComparisonOption['deductedLeftovers'] = []
  const marketItemCounts: Partial<Record<SupermarketId, number>> = {}

  let totalPrice = 0
  let totalRegularPrice = 0
  let offerHitCount = 0

  // Für kombinierte Strategie: Falls Artikel nirgendwo im Angebot ist, dem Markt mit mehr Angebotstreffern zuordnen
  const preOfferCounts: Record<PrimaryMarketId, number> = { aldi_sued: 0, lidl: 0 }
  if (params.strategy === 'combined') {
    for (const agg of params.aggregated) {
      const best = findBestOfferForIngredient(
        {
          ...agg,
          amount: agg.totalNeeded,
        },
        activeOffers,
      )
      if (best && (best.market === 'aldi_sued' || best.market === 'lidl')) {
        preOfferCounts[best.market] += 1
      }
    }
  }
  const defaultCombinedMarket: PrimaryMarketId =
    preOfferCounts.aldi_sued >= preOfferCounts.lidl ? 'aldi_sued' : 'lidl'

  for (const agg of params.aggregated) {
    let needed = agg.totalNeeded
    let deductedNote: string | undefined

    const matchingLeftover = params.leftovers.find(
      (l) => l.normalizedKey === agg.normalizedKey && l.unit === agg.unit && l.amount > 0,
    )
    if (matchingLeftover) {
      const used = Math.min(needed, matchingLeftover.amount)
      needed = Math.max(0, Math.round((needed - used) * 100) / 100)
      const remainingAmount = Math.max(0, Math.round((matchingLeftover.amount - used) * 100) / 100)
      deductedLeftovers.push({
        leftoverId: matchingLeftover.id,
        name: matchingLeftover.name,
        usedAmount: used,
        unit: matchingLeftover.unit,
        remainingAmount,
      })
      if (used > 0) {
        deductedNote = `${formatAmount(used, matchingLeftover.unit)} aus Resten abgezogen`
      }
    }

    if (needed <= 0.01) {
      continue
    }

    const pkgSize = Math.max(0.1, agg.standardPackageSize)
    const packagesToBuy = Math.max(1, Math.ceil(needed / pkgSize))
    const totalBought = Math.round(packagesToBuy * pkgSize * 100) / 100
    const remainingAfterUse = Math.round((totalBought - needed) * 100) / 100

    if (agg.trackLeftover && remainingAfterUse >= pkgSize * 0.15) {
      projectedLeftovers.push({
        name: agg.name,
        normalizedKey: agg.normalizedKey,
        amount: remainingAfterUse,
        unit: agg.standardPackageUnit,
        category: agg.category,
        note: `Übrig aus Packung (${packagesToBuy}× ${formatAmount(pkgSize, agg.standardPackageUnit)})`,
      })
    }

    const bestOffer = findBestOfferForIngredient(
      {
        ...agg,
        amount: needed,
      },
      activeOffers,
    )

    let targetMarket: PrimaryMarketId
    if (params.strategy === 'combined') {
      targetMarket =
        bestOffer && (bestOffer.market === 'aldi_sued' || bestOffer.market === 'lidl')
          ? bestOffer.market
          : defaultCombinedMarket
    } else {
      targetMarket = params.strategy
    }

    const isOffer = Boolean(bestOffer && bestOffer.price < bestOffer.regularPrice)
    const unitPrice = bestOffer ? bestOffer.price : agg.regularPackagePrice
    const regularUnitPrice = bestOffer ? bestOffer.regularPrice : agg.regularPackagePrice

    const itemPrice = Math.round(packagesToBuy * unitPrice * 100) / 100
    const itemRegularPrice = Math.round(packagesToBuy * regularUnitPrice * 100) / 100
    const itemSavings = Math.max(0, Math.round((itemRegularPrice - itemPrice) * 100) / 100)

    totalPrice += itemPrice
    totalRegularPrice += itemRegularPrice
    if (isOffer) offerHitCount += 1

    marketItemCounts[targetMarket] = (marketItemCounts[targetMarket] ?? 0) + 1

    const displayQuantity =
      agg.unit === 'Stück' || agg.unit === 'Dose' || agg.unit === 'Packung' || agg.unit === 'Glas'
        ? formatAmount(packagesToBuy, agg.unit)
        : formatAmount(totalBought, agg.unit)

    const packageInfo =
      packagesToBuy > 1
        ? `${packagesToBuy}× ${formatAmount(pkgSize, agg.standardPackageUnit)} (benötigt: ${formatAmount(needed, agg.unit)})`
        : remainingAfterUse >= pkgSize * 0.15 && agg.trackLeftover
          ? `Benötigt: ${formatAmount(needed, agg.unit)} · Rest: ${formatAmount(remainingAfterUse, agg.standardPackageUnit)}`
          : undefined

    items.push({
      id: createId(`item_${params.strategy}`),
      name: agg.name,
      normalizedKey: agg.normalizedKey,
      amount: totalBought,
      unit: agg.unit,
      displayQuantity,
      packagesToBuy,
      packageInfo,
      category: agg.category,
      market: targetMarket,
      estimatedPrice: itemPrice,
      regularPrice: itemRegularPrice,
      isOffer,
      offerTitle: bestOffer?.title,
      offerSavings: itemSavings,
      checked: false,
      source: 'plan',
      recipeNames: agg.recipeNames,
      deductedLeftoverNote: deductedNote,
    })
  }

  totalPrice = Math.round(totalPrice * 100) / 100
  totalRegularPrice = Math.round(totalRegularPrice * 100) / 100
  const totalSavings = Math.max(0, Math.round((totalRegularPrice - totalPrice) * 100) / 100)

  return {
    strategy: params.strategy,
    label: params.label,
    subtitle: params.subtitle,
    totalPrice,
    totalRegularPrice,
    totalSavings,
    offerHitCount,
    marketItemCounts,
    items,
    projectedLeftovers,
    deductedLeftovers,
  }
}

export function buildMarketComparisons(params: {
  plan: PlannedDay[]
  recipes: Recipe[]
  servings: number
  leftovers: LeftoverItem[]
  flyers: Record<SupermarketId, MarketFlyerState>
  shoppingDateIso?: string
  todayIso?: string
}): {
  aldiOnly: MarketComparisonOption
  lidlOnly: MarketComparisonOption
  combined: MarketComparisonOption
  savingsVsAldi: number
  savingsVsLidl: number
} {
  const referenceDateIso = params.shoppingDateIso ?? params.todayIso ?? toIsoDate()
  const aggregated = aggregatePlanIngredients(params.plan, params.recipes, params.servings)

  const aldiOnly = buildShoppingOption({
    strategy: 'aldi_sued',
    label: 'Nur Aldi Süd',
    subtitle: 'Alles bequem in einem Markt erledigen',
    aggregated,
    leftovers: params.leftovers,
    flyers: params.flyers,
    todayIso: referenceDateIso,
  })

  const lidlOnly = buildShoppingOption({
    strategy: 'lidl',
    label: 'Nur Lidl',
    subtitle: 'Alles bequem in einem Markt erledigen',
    aggregated,
    leftovers: params.leftovers,
    flyers: params.flyers,
    todayIso: referenceDateIso,
  })

  const combined = buildShoppingOption({
    strategy: 'combined',
    label: 'Kombiniert (Aldi Süd + Lidl)',
    subtitle: 'Maximale Ersparnis durch beste Angebote beider Märkte',
    aggregated,
    leftovers: params.leftovers,
    flyers: params.flyers,
    todayIso: referenceDateIso,
  })

  return {
    aldiOnly,
    lidlOnly,
    combined,
    savingsVsAldi: Math.max(0, Math.round((aldiOnly.totalPrice - combined.totalPrice) * 100) / 100),
    savingsVsLidl: Math.max(0, Math.round((lidlOnly.totalPrice - combined.totalPrice) * 100) / 100),
  }
}

function normalizeFuzzyText(input: string): string {
  return input
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0
  if (Math.abs(a.length - b.length) > 2) return 3
  const dp: number[] = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0]
    dp[0] = i
    for (let j = 1; j <= b.length; j++) {
      const temp = dp[j]
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost)
      prev = temp
    }
  }
  return dp[b.length]
}

function isFuzzyTokenMatch(searchTerm: string, offerText: string, offerWords: string[]): boolean {
  const cleanedTerm = normalizeFuzzyText(searchTerm)
  if (!cleanedTerm || cleanedTerm.length < 2) return false

  // Direkter Substring-Treffer (z. B. "nutella" in "ferrero nutella 450g glas")
  if (offerText.includes(cleanedTerm)) return true

  // Mehrwort-Treffer: Alle signifikanten Wörter des Suchbegriffs müssen vorkommen
  const termWords = cleanedTerm.split(' ').filter((w) => w.length >= 2)
  if (termWords.length > 1) {
    return termWords.every((tw) =>
      offerWords.some((ow) => ow.includes(tw) || (tw.length >= 5 && levenshteinDistance(tw, ow) <= 1)),
    )
  }

  // Einzelwort unscharf (z. B. kleine Tippfehler wie "mozarella" vs "mozzarella" oder "olivenoel")
  const word = termWords[0]
  if (!word) return false
  return offerWords.some((ow) => {
    if (ow.includes(word) || (ow.length >= 4 && word.includes(ow))) return true
    if (word.length >= 5 && ow.length >= 5) {
      return levenshteinDistance(word, ow) <= 1
    }
    return false
  })
}

export function findRadarMatchesForOffers(
  radarItems: RadarItem[],
  offers: OfferItem[],
): RadarMatch[] {
  const matches: RadarMatch[] = []

  for (const radarItem of radarItems) {
    const searchTerms = Array.from(
      new Set([radarItem.name, ...radarItem.keywords].filter((s) => s.trim().length > 0)),
    )

    for (const offer of offers) {
      if (
        radarItem.preferredMarkets.length > 0 &&
        !radarItem.preferredMarkets.includes(offer.market)
      ) {
        continue
      }

      const combinedOfferText = normalizeFuzzyText(
        [
          offer.title,
          offer.name ?? '',
          offer.brand ?? '',
          offer.normalizedKey.replace(/_/g, ' '),
          ...offer.keywords,
        ].join(' '),
      )
      const offerWords = combinedOfferText.split(' ').filter((w) => w.length >= 2)

      const isHit = searchTerms.some((term) =>
        isFuzzyTokenMatch(term, combinedOfferText, offerWords),
      )

      if (isHit) {
        const meetsTargetPrice =
          radarItem.targetPrice === null ? true : offer.price <= radarItem.targetPrice
        const savingsVsRegular = Math.max(
          0,
          Math.round((offer.regularPrice - offer.price) * 100) / 100,
        )
        matches.push({
          radarItem,
          offer,
          meetsTargetPrice,
          savingsVsRegular,
        })
      }
    }
  }

  return matches.sort((a, b) => {
    if (a.meetsTargetPrice !== b.meetsTargetPrice) return a.meetsTargetPrice ? -1 : 1
    return a.offer.price - b.offer.price
  })
}

export function findRadarMatches(
  radarItems: RadarItem[],
  flyers: Record<SupermarketId, MarketFlyerState>,
  todayIso: string = toIsoDate(),
): RadarMatch[] {
  const activeOffers = getActiveOffersByMarket(
    flyers,
    ['aldi_sued', 'lidl', 'kaufland', 'netto'],
    todayIso,
  )
  return findRadarMatchesForOffers(radarItems, activeOffers)
}
