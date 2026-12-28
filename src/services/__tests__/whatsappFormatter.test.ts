import { describe, expect, it } from 'vitest'
import { DEFAULT_AISLE_ORDER } from '../../constants/markets'
import type { ShoppingListState } from '../../types'
import { formatShoppingListForWhatsApp } from '../whatsappFormatter'

describe('formatShoppingListForWhatsApp', () => {
  const sampleList: ShoppingListState = {
    id: 'test_list',
    createdAt: '2026-12-28',
    daysCount: 4,
    servings: 3,
    strategy: 'combined',
    plannedRecipeIds: [],
    items: [
      {
        id: '1',
        name: 'Brokkoli',
        normalizedKey: 'brokkoli',
        amount: 1,
        unit: 'Stück',
        displayQuantity: '1x',
        packagesToBuy: 1,
        category: 'produce',
        market: 'aldi_sued',
        estimatedPrice: 1.19,
        regularPrice: 1.69,
        isOffer: true,
        offerSavings: 0.5,
        checked: false,
        source: 'plan',
      },
      {
        id: '2',
        name: 'Möhren',
        normalizedKey: 'moehren',
        amount: 500,
        unit: 'g',
        displayQuantity: '500 g',
        packagesToBuy: 1,
        category: 'produce',
        market: 'aldi_sued',
        estimatedPrice: 0.99,
        regularPrice: 0.99,
        isOffer: false,
        offerSavings: 0,
        checked: true,
        source: 'plan',
      },
      {
        id: '3',
        name: 'Penne',
        normalizedKey: 'penne',
        amount: 500,
        unit: 'g',
        displayQuantity: '500 g',
        packagesToBuy: 1,
        category: 'pantry',
        market: 'lidl',
        estimatedPrice: 0.75,
        regularPrice: 1.19,
        isOffer: true,
        offerSavings: 0.44,
        checked: false,
        source: 'plan',
      },
    ],
  }

  it('excludes checked items by default and formats supermarkets and categories for WhatsApp', () => {
    const text = formatShoppingListForWhatsApp(sampleList, {
      aisleOrder: DEFAULT_AISLE_ORDER,
      includeChecked: false,
    })

    expect(text).toContain('🛒 *Einkaufsliste* (4 Tage)')
    expect(text).toContain('*ALDI SÜD*')
    expect(text).toContain('🥦 _Obst & Gemüse_')
    expect(text).toContain('• 1x Brokkoli (Angebot 1,19 €)')
    expect(text).not.toContain('Möhren')
    expect(text).toContain('*LIDL*')
    expect(text).toContain('🍝 _Trockensortiment & Konserven_')
    expect(text).toContain('• 500 g Penne (Angebot 0,75 €)')
  })

  it('includes checked items when includeChecked is true', () => {
    const text = formatShoppingListForWhatsApp(sampleList, {
      aisleOrder: DEFAULT_AISLE_ORDER,
      includeChecked: true,
    })
    expect(text).toContain('✅ 500 g Möhren')
  })

  it('formats shoppingDate and concrete cookingDates in the WhatsApp header', () => {
    const datedList: ShoppingListState = {
      ...sampleList,
      daysCount: 3,
      shoppingDate: '2027-01-04',
      cookingDates: ['2027-01-05', '2027-01-06', '2027-01-08'],
    }
    const text = formatShoppingListForWhatsApp(datedList, {
      aisleOrder: DEFAULT_AISLE_ORDER,
      includeChecked: false,
    })
    expect(text).toContain(
      '🛒 *Einkaufsliste für Mo, 04.01.* (Kochen: Di 05.01., Mi 06.01., Fr 08.01.)',
    )
  })
})
