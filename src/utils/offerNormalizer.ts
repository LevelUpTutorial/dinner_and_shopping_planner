import type { AisleCategoryId, OfferItem, SupermarketId } from '../types'
import { addDaysIso, createId, normalizeKey, toIsoDate } from './dateAndFormat'

export interface RawExtractedOffer {
  name: string
  brand?: string | null
  price: number
  regularPrice?: number | null
  unitOrAmount?: string | null
  normalizedCategory?: string | null
  validFrom?: string | null
  validTo?: string | null
  store?: string | null
  isVegetarianLikely?: boolean | null
}

const VALID_CATEGORIES = new Set<AisleCategoryId>([
  'produce',
  'bakery',
  'dairy',
  'protein',
  'pantry',
  'frozen',
  'drinks_misc',
])

const CANONICAL_KEY_RULES: [RegExp, string][] = [
  [/brokkoli|broccoli/, 'brokkoli'],
  [/mozzarella/, 'mozzarella'],
  [/schmand|sauerrahm/, 'schmand'],
  [/kirschtomat|cherrytomat|rispentomat|datteltomat/, 'kirschtomaten'],
  [/passierte\s*tomat|tomaten\s*passiert/, 'passierte_tomaten'],
  [/m[oö]hren|karotten|bundm[oö]hren/, 'moehren'],
  [/feta|hirtenk[aä]se|schafsk[aä]se/, 'feta'],
  [/gnocchi/, 'gnocchi'],
  [/rote\s*linsen/, 'rote_linsen'],
  [/paprika/, 'paprika'],
  [/champignon/, 'champignons'],
  [/kokosmilch/, 'kokosmilch'],
  [/penne|rigatoni|fusilli|spaghetti|pasta|nudeln/, 'penne'],
  [/schlagsahne|kochdahne|kochcreme|sahne/, 'sahne'],
  [/zucchini/, 'zucchini'],
  [/s[uü][sß]kartoffel/, 'suesskartoffeln'],
  [/blattspinat|rahmspinat|spinat/, 'spinat_tk'],
  [/kichererbs/, 'kichererbsen'],
  [/halloumi|grillk[aä]se/, 'halloumi'],
  [/kartoffel/, 'kartoffeln'],
  [/basmati|jasminreis|langkornreis|reis/, 'basmatireis'],
  [/fr[uü]hlingszwiebel|lauchzwiebel/, 'fruehlingszwiebeln'],
  [/lauch|porree/, 'lauch'],
  [/gouda|reibek[aä]se|emmentaler|streuk[aä]se/, 'gouda'],
  [/oliven[oö]l/, 'olivenoel'],
  [/nutella/, 'nutella'],
  [/kaffee|espresso|caff[eè]|dallmayr|lavazza|jacobs|melitta|tchibo/, 'kaffee'],
  [/haferdrink|hafermilch/, 'hafermilch'],
  [/tortellini/, 'tortellini'],
  [/sp[aä]tzle/, 'spaetzle'],
  [/wrap|tortilla/, 'wraps'],
  [/flammkuchenteig|bl[aä]tterteig/, 'flammkuchenteig'],
  [/freilandeier|bio-?eier|\beier\b/, 'eier'],
  [/butter|kerrygold/, 'butter'],
  [/pesto/, 'pesto'],
  [/h[aä]hnchenbrust|h[aä]hnchenfilet|putenbrust/, 'haehnchenbrust'],
  [/rinderhack|hackfleisch/, 'rinderhack'],
  [/lachsfilet|wildlachs/, 'lachsfilet'],
  [/apfelmus|apfelmark/, 'apfelmus'],
  [/baguette|ciabatta/, 'baguette'],
]

export function inferCanonicalIngredientKey(name: string, brand?: string): string {
  const combined = `${brand ?? ''} ${name}`.toLowerCase()
  for (const [pattern, key] of CANONICAL_KEY_RULES) {
    if (pattern.test(combined)) {
      return key
    }
  }
  return normalizeKey(name.split('(')[0]) || 'artikel'
}

export function normalizeAisleCategory(raw?: string | null): AisleCategoryId {
  if (!raw) return 'pantry'
  const cleaned = raw.trim().toLowerCase() as AisleCategoryId
  if (VALID_CATEGORIES.has(cleaned)) return cleaned

  if (cleaned.includes('obst') || cleaned.includes('gem') || cleaned.includes('produce')) {
    return 'produce'
  }
  if (cleaned.includes('back') || cleaned.includes('brot') || cleaned.includes('bakery')) {
    return 'bakery'
  }
  if (cleaned.includes('kühl') || cleaned.includes('milch') || cleaned.includes('käse') || cleaned.includes('dairy')) {
    return 'dairy'
  }
  if (cleaned.includes('fleisch') || cleaned.includes('veggie') || cleaned.includes('tofu') || cleaned.includes('protein')) {
    return 'protein'
  }
  if (cleaned.includes('tiefk') || cleaned.includes('tk') || cleaned.includes('frozen')) {
    return 'frozen'
  }
  if (cleaned.includes('getr') || cleaned.includes('kaffee') || cleaned.includes('haushalt') || cleaned.includes('drink')) {
    return 'drinks_misc'
  }
  return 'pantry'
}

export function parseUnitOrAmount(unitOrAmount?: string | null): {
  packageSize: number
  packageUnit: string
  unitText: string
} {
  const raw = (unitOrAmount ?? '').trim()
  if (!raw) {
    return { packageSize: 1, packageUnit: 'Stück', unitText: 'Aktionspackung' }
  }

  const lower = raw.toLowerCase()

  // Gewicht: kg -> g konvertieren für konsistentes Rezept-Rechnen
  const kgMatch = lower.match(/(\d+(?:[.,]\d+)?)\s*kg\b/)
  if (kgMatch) {
    const val = Number.parseFloat(kgMatch[1].replace(',', '.'))
    if (!Number.isNaN(val) && val > 0) {
      return { packageSize: Math.round(val * 1000), packageUnit: 'g', unitText: raw }
    }
  }

  const gMatch = lower.match(/(\d+(?:[.,]\d+)?)\s*g\b/)
  if (gMatch) {
    const val = Number.parseFloat(gMatch[1].replace(',', '.'))
    if (!Number.isNaN(val) && val > 0) {
      return { packageSize: Math.round(val), packageUnit: 'g', unitText: raw }
    }
  }

  // Volumen: ml oder l
  const mlMatch = lower.match(/(\d+(?:[.,]\d+)?)\s*ml\b/)
  if (mlMatch) {
    const val = Number.parseFloat(mlMatch[1].replace(',', '.'))
    if (!Number.isNaN(val) && val > 0) {
      return { packageSize: Math.round(val), packageUnit: 'ml', unitText: raw }
    }
  }

  const literMatch = lower.match(/(\d+(?:[.,]\d+)?)\s*(?:l|liter)\b/)
  if (literMatch) {
    const val = Number.parseFloat(literMatch[1].replace(',', '.'))
    if (!Number.isNaN(val) && val > 0) {
      return { packageSize: Math.round(val * 1000), packageUnit: 'ml', unitText: raw }
    }
  }

  if (lower.includes('bund')) {
    return { packageSize: 1, packageUnit: 'Bund', unitText: raw }
  }
  if (lower.includes('dose')) {
    return { packageSize: 1, packageUnit: 'Dose', unitText: raw }
  }
  if (lower.includes('glas')) {
    return { packageSize: 1, packageUnit: 'Glas', unitText: raw }
  }

  const packCountMatch = lower.match(/(\d+)\s*(?:er|stück|stk|st\.|stangen)\b/)
  if (packCountMatch) {
    const count = Number.parseInt(packCountMatch[1], 10)
    if (!Number.isNaN(count) && count > 0) {
      return {
        packageSize: count,
        packageUnit: lower.includes('stangen') ? 'Stangen' : 'Stück',
        unitText: raw,
      }
    }
  }

  return { packageSize: 1, packageUnit: 'Stück', unitText: raw }
}

function sanitizeIsoDate(candidate: string | null | undefined, fallback: string): string {
  if (!candidate) return fallback
  const trimmed = candidate.trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return trimmed
  }
  const germanMatch = trimmed.match(/^(\d{1,2})\.(\d{1,2})\.(\d{2,4})$/)
  if (germanMatch) {
    const dd = germanMatch[1].padStart(2, '0')
    const mm = germanMatch[2].padStart(2, '0')
    const yyyy = germanMatch[3].length === 2 ? `20${germanMatch[3]}` : germanMatch[3]
    return `${yyyy}-${mm}-${dd}`
  }
  return fallback
}

export function normalizeExtractedOffer(
  raw: RawExtractedOffer,
  market: SupermarketId,
  todayIso: string = toIsoDate(),
): OfferItem | null {
  const cleanName = (raw.name ?? '').trim()
  const price = typeof raw.price === 'number' ? raw.price : Number(raw.price)
  if (!cleanName || Number.isNaN(price) || price <= 0 || price > 200) {
    return null
  }

  const brand = raw.brand?.trim() || undefined
  const unitOrAmount = raw.unitOrAmount?.trim() || ''
  const parsedUnit = parseUnitOrAmount(unitOrAmount)
  const category = normalizeAisleCategory(raw.normalizedCategory)
  const validFrom = sanitizeIsoDate(raw.validFrom, todayIso)
  const validUntil = sanitizeIsoDate(raw.validTo, addDaysIso(todayIso, 6))

  const regularCandidate =
    typeof raw.regularPrice === 'number' && raw.regularPrice > price
      ? raw.regularPrice
      : Math.round(price * 1.28 * 100) / 100

  const displayParts = [
    brand && !cleanName.toLowerCase().includes(brand.toLowerCase()) ? brand : null,
    cleanName,
  ].filter(Boolean)
  const baseTitle = displayParts.join(' ')
  const title =
    unitOrAmount && !baseTitle.toLowerCase().includes(unitOrAmount.toLowerCase())
      ? `${baseTitle} (${unitOrAmount})`
      : baseTitle

  const normalizedKey = inferCanonicalIngredientKey(cleanName, brand)
  const keywordTokens = Array.from(
    new Set(
      [
        normalizedKey,
        cleanName.toLowerCase(),
        brand?.toLowerCase() ?? '',
        ...baseTitle
          .toLowerCase()
          .split(/[\s,()/-]+/)
          .filter((tok) => tok.length >= 3),
      ].filter(Boolean),
    ),
  )

  return {
    id: createId(`gem_${market}`),
    market,
    store: market,
    name: cleanName,
    brand,
    unitOrAmount: unitOrAmount || parsedUnit.unitText,
    normalizedCategory: category,
    validFrom,
    validTo: validUntil,
    validUntil,
    isVegetarianLikely:
      typeof raw.isVegetarianLikely === 'boolean'
        ? raw.isVegetarianLikely
        : category !== 'protein',
    title,
    normalizedKey,
    keywords: keywordTokens,
    price: Math.round(price * 100) / 100,
    regularPrice: Math.round(regularCandidate * 100) / 100,
    packageSize: parsedUnit.packageSize,
    packageUnit: parsedUnit.packageUnit,
    unitText: parsedUnit.unitText,
    category,
  }
}

export function deduplicateOffers(offers: OfferItem[]): OfferItem[] {
  const seen = new Map<string, OfferItem>()
  for (const offer of offers) {
    const key = `${offer.market}::${normalizeKey(offer.name ?? offer.title)}::${offer.price.toFixed(2)}`
    if (!seen.has(key)) {
      seen.set(key, offer)
    }
  }
  return Array.from(seen.values())
}
