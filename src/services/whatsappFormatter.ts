import { AISLE_CATEGORIES, SHOPPING_GROUP_LABELS } from '../constants/markets'
import type {
  AisleCategoryId,
  ShoppingItem,
  ShoppingListState,
  ShoppingSupermarketGroup,
} from '../types'
import { formatEuro, formatWeekdayDate, isValidIsoDate } from '../utils/dateAndFormat'

const MARKET_ORDER: ShoppingSupermarketGroup[] = [
  'aldi_sued',
  'lidl',
  'kaufland',
  'netto',
  'other',
]

export interface FormatWhatsAppOptions {
  includeChecked?: boolean
  aisleOrder: AisleCategoryId[]
}

function buildWhatsAppHeader(shoppingList: ShoppingListState): string {
  const validShoppingDate = isValidIsoDate(shoppingList.shoppingDate)
    ? shoppingList.shoppingDate
    : null
  const validCookingDates = (shoppingList.cookingDates ?? []).filter((d) => isValidIsoDate(d))

  const titlePart = validShoppingDate
    ? `🛒 *Einkaufsliste für ${formatWeekdayDate(validShoppingDate, true)}*`
    : '🛒 *Einkaufsliste*'

  if (validCookingDates.length > 0) {
    const formattedDays = validCookingDates.map((d) => formatWeekdayDate(d, false)).join(', ')
    return `${titlePart} (Kochen: ${formattedDays})`
  }

  if (shoppingList.daysCount > 0) {
    return `${titlePart} (${shoppingList.daysCount} ${shoppingList.daysCount === 1 ? 'Tag' : 'Tage'})`
  }

  return titlePart
}

export function formatShoppingListForWhatsApp(
  shoppingList: ShoppingListState,
  options: FormatWhatsAppOptions,
): string {
  const includeChecked = options.includeChecked ?? false
  const visibleItems = shoppingList.items.filter((item) => includeChecked || !item.checked)

  const headerLine = buildWhatsAppHeader(shoppingList)

  if (visibleItems.length === 0) {
    return `${headerLine}\n\nAlle Artikel sind bereits erledigt!`
  }

  const lines: string[] = [headerLine]

  for (const market of MARKET_ORDER) {
    const marketItems = visibleItems.filter((item) => item.market === market)
    if (marketItems.length === 0) continue

    lines.push('')
    lines.push(`*${SHOPPING_GROUP_LABELS[market]}*`)

    for (const categoryId of options.aisleOrder) {
      const categoryItems = marketItems.filter((item) => item.category === categoryId)
      if (categoryItems.length === 0) continue

      const meta = AISLE_CATEGORIES[categoryId]
      lines.push(`${meta.emoji} _${meta.label}_`)

      for (const item of categoryItems) {
        const qtyPrefix = item.displayQuantity ? `${item.displayQuantity} ` : ''
        const offerSuffix =
          item.isOffer && item.estimatedPrice > 0
            ? ` (Angebot ${formatEuro(item.estimatedPrice)})`
            : ''
        const checkedPrefix = item.checked ? '✅ ' : '• '
        lines.push(`${checkedPrefix}${qtyPrefix}${item.name}${offerSuffix}`)
      }
      lines.push('')
    }

    // Entferne doppelte Leerzeile am Ende einer Marktgruppe
    if (lines[lines.length - 1] === '') {
      lines.pop()
    }
  }

  return lines.join('\n').trim()
}

export function buildWhatsAppUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`
}

export async function shareShoppingListViaWhatsApp(
  text: string,
): Promise<'shared' | 'opened_url'> {
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({
        title: 'Einkaufsliste',
        text,
      })
      return 'shared'
    } catch (err) {
      // Nutzer hat Share-Sheet abgebrochen -> nicht noch ein Fenster öffnen
      if (err instanceof DOMException && err.name === 'AbortError') {
        return 'shared'
      }
    }
  }

  const url = buildWhatsAppUrl(text)
  window.open(url, '_blank', 'noopener,noreferrer')
  return 'opened_url'
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      // Fallback unten
    }
  }

  try {
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.setAttribute('readonly', '')
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(textarea)
    return ok
  } catch {
    return false
  }
}

export function groupShoppingItems(
  items: ShoppingItem[],
  aisleOrder: AisleCategoryId[],
): {
  market: ShoppingSupermarketGroup
  categories: {
    category: AisleCategoryId
    items: ShoppingItem[]
  }[]
}[] {
  const grouped: {
    market: ShoppingSupermarketGroup
    categories: { category: AisleCategoryId; items: ShoppingItem[] }[]
  }[] = []

  for (const market of MARKET_ORDER) {
    const marketItems = items.filter((item) => item.market === market)
    if (marketItems.length === 0) continue

    const categories: { category: AisleCategoryId; items: ShoppingItem[] }[] = []
    for (const category of aisleOrder) {
      const catItems = marketItems.filter((item) => item.category === category)
      if (catItems.length > 0) {
        categories.push({ category, items: catItems })
      }
    }
    if (categories.length > 0) {
      grouped.push({ market, categories })
    }
  }

  return grouped
}
