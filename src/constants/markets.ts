import type {
  AisleCategoryId,
  AisleCategoryMeta,
  PrimaryMarketId,
  ShoppingSupermarketGroup,
  SupermarketId,
  SupermarketMeta,
} from '../types'

export const PRIMARY_MARKETS: PrimaryMarketId[] = ['aldi_sued', 'lidl']
export const SECONDARY_MARKETS: SupermarketId[] = ['kaufland', 'netto']
export const ALL_MARKETS: SupermarketId[] = ['aldi_sued', 'lidl', 'kaufland', 'netto']

export const SUPERMARKETS: Record<SupermarketId, SupermarketMeta> = {
  aldi_sued: {
    id: 'aldi_sued',
    name: 'Aldi Süd',
    shortName: 'Aldi Süd',
    role: 'primary',
    accentBg: 'bg-sky-600 dark:bg-sky-500',
    accentText: 'text-sky-700 dark:text-sky-300',
    badgeClass:
      'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/60 dark:text-sky-200 dark:border-sky-800/70',
  },
  lidl: {
    id: 'lidl',
    name: 'Lidl',
    shortName: 'Lidl',
    role: 'primary',
    accentBg: 'bg-blue-700 dark:bg-blue-500',
    accentText: 'text-blue-700 dark:text-blue-300',
    badgeClass:
      'bg-amber-50 text-blue-900 border-amber-300 dark:bg-blue-950/60 dark:text-amber-200 dark:border-blue-800/70',
  },
  kaufland: {
    id: 'kaufland',
    name: 'Kaufland',
    shortName: 'Kaufland',
    role: 'secondary',
    accentBg: 'bg-rose-600 dark:bg-rose-500',
    accentText: 'text-rose-700 dark:text-rose-300',
    badgeClass:
      'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-800/70',
  },
  netto: {
    id: 'netto',
    name: 'Netto',
    shortName: 'Netto',
    role: 'secondary',
    accentBg: 'bg-red-600 dark:bg-red-500',
    accentText: 'text-red-700 dark:text-red-300',
    badgeClass:
      'bg-red-50 text-red-800 border-red-200 dark:bg-red-950/60 dark:text-red-200 dark:border-red-800/70',
  },
}

export const SHOPPING_GROUP_LABELS: Record<ShoppingSupermarketGroup, string> = {
  aldi_sued: 'ALDI SÜD',
  lidl: 'LIDL',
  kaufland: 'KAUFLAND',
  netto: 'NETTO',
  other: 'SONSTIGES',
}

export const DEFAULT_AISLE_ORDER: AisleCategoryId[] = [
  'produce',
  'bakery',
  'dairy',
  'protein',
  'pantry',
  'frozen',
  'drinks_misc',
]

export const AISLE_CATEGORIES: Record<AisleCategoryId, AisleCategoryMeta> = {
  produce: {
    id: 'produce',
    label: 'Obst & Gemüse',
    shortLabel: 'Obst & Gemüse',
    emoji: '🥦',
  },
  bakery: {
    id: 'bakery',
    label: 'Backwaren',
    shortLabel: 'Backwaren',
    emoji: '🥖',
  },
  dairy: {
    id: 'dairy',
    label: 'Kühlregal & Milchprodukte',
    shortLabel: 'Kühlregal',
    emoji: '🧀',
  },
  protein: {
    id: 'protein',
    label: 'Veggie-Alternativen / Fleisch',
    shortLabel: 'Veggie / Fleisch',
    emoji: '🌱',
  },
  pantry: {
    id: 'pantry',
    label: 'Trockensortiment & Konserven',
    shortLabel: 'Trockensortiment',
    emoji: '🍝',
  },
  frozen: {
    id: 'frozen',
    label: 'Tiefkühl',
    shortLabel: 'Tiefkühl',
    emoji: '🧊',
  },
  drinks_misc: {
    id: 'drinks_misc',
    label: 'Getränke & Sonstiges',
    shortLabel: 'Getränke & Sonst.',
    emoji: '🧃',
  },
}

export const QUICK_FILTER_TAGS = [
  '20 Min',
  'One-Pot',
  'Ofen',
  'Günstig',
  'Familienliebling',
  'Meal-Prep',
] as const

export const ALL_RECIPE_TAGS = [
  'Vegetarisch',
  '20 Min',
  'One-Pot',
  'Ofen',
  'Günstig',
  'Familienliebling',
  'Meal-Prep',
  'Pasta',
  'Reis',
  'Suppe',
  'Pfanne',
  'Salat',
  'Mit Fleisch',
] as const
