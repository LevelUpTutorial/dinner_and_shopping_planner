import { describe, expect, it } from 'vitest'
import { createDemoAppState } from '../../data/demoData'
import {
  deduplicateOffers,
  inferCanonicalIngredientKey,
  normalizeExtractedOffer,
  parseUnitOrAmount,
} from '../../utils/offerNormalizer'
import { findRadarMatchesForOffers } from '../scoring'
import { exportAppStateJson } from '../storage'

describe('offerNormalizer', () => {
  it('parses German supermarket units and amounts accurately', () => {
    expect(parseUnitOrAmount('1 kg')).toMatchObject({ packageSize: 1000, packageUnit: 'g' })
    expect(parseUnitOrAmount('450 g Glas')).toMatchObject({ packageSize: 450, packageUnit: 'g' })
    expect(parseUnitOrAmount('1,5 L')).toMatchObject({ packageSize: 1500, packageUnit: 'ml' })
    expect(parseUnitOrAmount('2 Stangen')).toMatchObject({ packageSize: 2, packageUnit: 'Stangen' })
    expect(parseUnitOrAmount('1 Bund')).toMatchObject({ packageSize: 1, packageUnit: 'Bund' })
  })

  it('infers canonical ingredient keys for real German grocery brochure titles', () => {
    expect(inferCanonicalIngredientKey('Bio-Brokkoli frisch')).toBe('brokkoli')
    expect(inferCanonicalIngredientKey('Nutella Nuss-Nugat-Creme', 'Ferrero')).toBe('nutella')
    expect(inferCanonicalIngredientKey('Natives Olivenöl Extra', 'Bertolli')).toBe('olivenoel')
    expect(inferCanonicalIngredientKey('Prodomo Filterkaffee', 'Dallmayr')).toBe('kaffee')
    expect(inferCanonicalIngredientKey('Frische Schlagsahne 30 %')).toBe('sahne')
  })

  it('normalizes structured Gemini offer payload and deduplicates repeats', () => {
    const o1 = normalizeExtractedOffer(
      {
        name: 'Nutella',
        brand: 'Ferrero',
        price: 2.79,
        regularPrice: 3.99,
        unitOrAmount: '450 g Glas',
        normalizedCategory: 'pantry',
        validFrom: '2026-12-28',
        validTo: '2027-01-03',
        store: 'kaufland',
        isVegetarianLikely: true,
      },
      'kaufland',
      '2026-12-28',
    )
    const o2 = normalizeExtractedOffer(
      {
        name: 'Nutella',
        brand: 'Ferrero',
        price: 2.79,
        unitOrAmount: '450 g Glas',
        normalizedCategory: 'pantry',
        store: 'kaufland',
        isVegetarianLikely: true,
      },
      'kaufland',
      '2026-12-28',
    )

    expect(o1).not.toBeNull()
    expect(o1!.title).toBe('Ferrero Nutella (450 g Glas)')
    expect(o1!.normalizedKey).toBe('nutella')
    expect(o1!.validUntil).toBe('2027-01-03')
    expect(o1!.isVegetarianLikely).toBe(true)

    const deduped = deduplicateOffers([o1!, o2!])
    expect(deduped).toHaveLength(1)
  })
})

describe('fuzzy radar matching on newly imported offers', () => {
  it('matches "Nutella" against "Ferrero Nutella 450g" and "Nutella 750g" and checks targetPrice', () => {
    const state = createDemoAppState('2026-12-28')
    const offers = [
      normalizeExtractedOffer(
        {
          name: 'Nutella',
          brand: 'Ferrero',
          price: 2.69,
          regularPrice: 3.99,
          unitOrAmount: '450 g',
          normalizedCategory: 'pantry',
          store: 'kaufland',
          isVegetarianLikely: true,
        },
        'kaufland',
        '2026-12-28',
      )!,
      normalizeExtractedOffer(
        {
          name: 'Nutella Vorratsglas',
          price: 4.49,
          regularPrice: 5.49,
          unitOrAmount: '750 g',
          normalizedCategory: 'pantry',
          store: 'kaufland',
          isVegetarianLikely: true,
        },
        'kaufland',
        '2026-12-28',
      )!,
    ]

    const matches = findRadarMatchesForOffers(state.radarItems, offers)
    expect(matches).toHaveLength(2)
    expect(matches[0].offer.price).toBe(2.69)
    expect(matches[0].meetsTargetPrice).toBe(true)
    expect(matches[1].offer.price).toBe(4.49)
    expect(matches[1].meetsTargetPrice).toBe(false)
  })
})

describe('backup JSON export safety', () => {
  it('strips Gemini API key by default unless includeApiKey is explicitly true', () => {
    const state = createDemoAppState('2026-12-28')
    state.settings.geminiApiKey = 'AIzaTestSecretKey12345'

    const safeJson = JSON.parse(exportAppStateJson(state))
    expect(safeJson.settings.geminiApiKey).toBe('')

    const withKeyJson = JSON.parse(exportAppStateJson(state, { includeApiKey: true }))
    expect(withKeyJson.settings.geminiApiKey).toBe('AIzaTestSecretKey12345')
  })
})
