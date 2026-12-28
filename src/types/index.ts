export type SupermarketId = 'aldi_sued' | 'lidl' | 'kaufland' | 'netto'

export type PrimaryMarketId = 'aldi_sued' | 'lidl'

export type ShoppingSupermarketGroup = SupermarketId | 'other'

export type AisleCategoryId =
  | 'produce'
  | 'bakery'
  | 'dairy'
  | 'protein'
  | 'pantry'
  | 'frozen'
  | 'drinks_misc'

export type TabId = 'planner' | 'shopping' | 'recipes' | 'radar' | 'leftovers'

export type ThemeMode = 'system' | 'light' | 'dark'

export type RecipeKind = 'staple' | 'variation' | 'discovery'

export type RatingValue = 'up' | 'down' | null

export type GeminiModelId = string

export interface GeminiModelOption {
  /** Modell-ID ohne das Präfix "models/", z. B. "gemini-2.5-flash" */
  id: GeminiModelId
  /** Lesbarer Anzeigename aus der Gemini API, z. B. "Gemini 2.5 Flash" */
  displayName: string
  /** Optionale Kurzbeschreibung aus der Gemini API */
  description?: string
}

export type RecipeTag =
  | 'Vegetarisch'
  | '20 Min'
  | 'One-Pot'
  | 'Ofen'
  | 'Günstig'
  | 'Familienliebling'
  | 'Meal-Prep'
  | 'Pasta'
  | 'Reis'
  | 'Suppe'
  | 'Pfanne'
  | 'Salat'
  | 'Mit Fleisch'

export interface SupermarketMeta {
  id: SupermarketId
  name: string
  shortName: string
  role: 'primary' | 'secondary'
  accentBg: string
  accentText: string
  badgeClass: string
}

export interface AisleCategoryMeta {
  id: AisleCategoryId
  label: string
  shortLabel: string
  emoji: string
}

export interface RecipeIngredient {
  /** Anzeige-Name, z. B. "Brokkoli" oder "Schmand" */
  name: string
  /** Normalisierter Schlüssel zum Abgleich mit Angeboten, Resten und Packungen */
  normalizedKey: string
  /** Menge bezogen auf recipe.baseServings */
  amount: number
  /** Einheit, z. B. "g", "ml", "Stück", "Bund", "Dose", "Packung" */
  unit: string
  category: AisleCategoryId
  /** Typische Standard-Packungsgröße im Supermarkt */
  standardPackageSize: number
  standardPackageUnit: string
  /** Geschätzter Normalpreis einer Standardpackung (ohne Angebot) in € */
  regularPackagePrice: number
  /** Ob offene Packungsreste sinnvoll im Tab "Reste" verfolgt werden sollen */
  trackLeftover?: boolean
  /** Markiert Haupt-/Anker-Zutat für Angebotssuche & Präferenzen */
  isAnchor?: boolean
}

export interface Recipe {
  id: string
  name: string
  description: string
  kind: RecipeKind
  /** Bei Variationen: Verweis auf das zugrunde liegende Stammgericht */
  variantOfId?: string
  variantNote?: string
  /** Kennzeichnet KI-generierte Entwürfe/Rezepte */
  aiGenerated?: boolean
  aiReason?: string
  isVegetarian: boolean
  prepTimeMin: number
  baseServings: number
  tags: string[]
  anchorIngredients: string[]
  ingredients: RecipeIngredient[]
  /** ISO-Datum YYYY-MM-DD des letzten Kochens */
  lastCookedDate: string | null
  rating: RatingValue
}

export interface OfferItem {
  id: string
  market: SupermarketId
  /** Strukturierte Prospekt-Felder (Gemini Structured Output) */
  name?: string
  brand?: string
  unitOrAmount?: string
  normalizedCategory?: AisleCategoryId
  validTo?: string // YYYY-MM-DD
  store?: SupermarketId
  isVegetarianLikely?: boolean
  /** Kombinierter Anzeige-Titel (z. B. "Ferrero Nutella (450 g Glas)") */
  title: string
  /** Normalisierter Zutatenschlüssel für exaktes Rezept-Matching */
  normalizedKey: string
  /** Suchbegriffe für Radar & Fuzzy-Matching */
  keywords: string[]
  price: number
  regularPrice: number
  packageSize: number
  packageUnit: string
  unitText: string
  category: AisleCategoryId
  validFrom: string // YYYY-MM-DD
  validUntil: string // YYYY-MM-DD
}

export interface MarketFlyerState {
  market: SupermarketId
  lastUploadedAt: string | null
  sourceFileName: string | null
  validFrom: string | null
  validUntil: string | null
  parserMode?: 'mock' | 'gemini'
  offers: OfferItem[]
}

export interface LeftoverItem {
  id: string
  name: string
  normalizedKey: string
  amount: number
  unit: string
  category: AisleCategoryId
  note?: string
  source: 'manual' | 'auto_plan'
  createdAt: string // YYYY-MM-DD
}

export interface RadarItem {
  id: string
  name: string
  keywords: string[]
  targetWindow: string // z. B. "In 2 Wochen", "In 1 Monat"
  targetPrice: number | null
  preferredMarkets: SupermarketId[]
  notes?: string
  createdAt: string
}

export interface PreferenceProfile {
  /** Präferenzpunkte je Tag (-20 bis +20) */
  tagScores: Record<string, number>
  /** Präferenzpunkte je normalisierter Anker-Zutat (-20 bis +20) */
  ingredientScores: Record<string, number>
}

export interface CookingHistoryEntry {
  id: string
  recipeId: string
  recipeName: string
  cookedDate: string // YYYY-MM-DD
  servings: number
}

export interface PlannerConfig {
  /** Anzahl geplanter Kochtage (synchronisiert mit cookingDates.length) */
  days: number
  /** Konkrete gewählte Kochtage als sortierte ISO-Daten (YYYY-MM-DD) */
  cookingDates: string[]
  /** Geplanter Einkaufstag als ISO-Datum (YYYY-MM-DD) */
  shoppingDate: string
  servings: number // 0.5er Schritte, z. B. 2.5, 3
  vegetarianOnly: boolean
  selectedTags: string[]
}

export interface ScoreBreakdown {
  base: number
  offerBonus: number
  leftoverBonus: number
  preferenceScore: number
  synergyBonus: number
  rotationPenalty: number
  total: number
}

export interface MatchedOfferBadge {
  ingredientName: string
  offerTitle: string
  market: SupermarketId
  offerPrice: number
  regularPrice: number
  savings: number
}

export interface MatchedLeftoverBadge {
  leftoverId: string
  leftoverName: string
  usedAmount: number
  unit: string
}

export interface PlannedDay {
  dayIndex: number // 0-basiert
  /** Konkretes geplantes Kochdatum (YYYY-MM-DD) */
  date: string
  recipeId: string
  confirmed: boolean
  score: ScoreBreakdown
  estimatedCost: number
  estimatedSavings: number
  matchedOffers: MatchedOfferBadge[]
  matchedLeftovers: MatchedLeftoverBadge[]
  synergyNotes: string[]
}

export interface ShoppingItem {
  id: string
  name: string
  normalizedKey: string
  amount: number
  unit: string
  displayQuantity: string
  packagesToBuy: number
  packageInfo?: string
  category: AisleCategoryId
  market: ShoppingSupermarketGroup
  estimatedPrice: number
  regularPrice: number
  isOffer: boolean
  offerTitle?: string
  offerSavings: number
  checked: boolean
  source: 'plan' | 'radar' | 'manual'
  recipeNames?: string[]
  deductedLeftoverNote?: string
}

export interface ProjectedLeftover {
  name: string
  normalizedKey: string
  amount: number
  unit: string
  category: AisleCategoryId
  note: string
}

export interface ShoppingListState {
  id: string
  createdAt: string
  daysCount: number
  /** Geplanter Einkaufstag (YYYY-MM-DD) */
  shoppingDate?: string | null
  /** Konkrete geplante Kochtage (sortierte YYYY-MM-DD Liste) */
  cookingDates?: string[]
  servings: number
  strategy: 'aldi_sued' | 'lidl' | 'combined' | 'manual'
  items: ShoppingItem[]
  plannedRecipeIds: string[]
}

export interface MarketComparisonOption {
  strategy: 'aldi_sued' | 'lidl' | 'combined'
  label: string
  subtitle: string
  totalPrice: number
  totalRegularPrice: number
  totalSavings: number
  offerHitCount: number
  marketItemCounts: Partial<Record<SupermarketId, number>>
  items: ShoppingItem[]
  projectedLeftovers: ProjectedLeftover[]
  deductedLeftovers: {
    leftoverId: string
    name: string
    usedAmount: number
    unit: string
    remainingAmount: number
  }[]
}

export interface RadarMatch {
  radarItem: RadarItem
  offer: OfferItem
  meetsTargetPrice: boolean
  savingsVsRegular: number
}

export interface AppSettings {
  theme: ThemeMode
  /** Anzahl Variationen/Entdeckungen pro Planung (0, 1 oder 2) */
  discoverySlotsPerPlan: number
  /** Laufweg-Reihenfolge der Supermarkt-Kategorien */
  aisleOrder: AisleCategoryId[]
  /** Persönlicher Google Gemini API-Key (ausschließlich lokal in localStorage) */
  geminiApiKey: string
  /** Gewählte Gemini-Modell-ID ohne "models/"-Präfix (z. B. gemini-flash-latest) */
  geminiModel: GeminiModelId
  /** Dynamisch abgerufene & gefilterte Gemini-Modelle (lokal im localStorage gespeichert) */
  availableGeminiModels: GeminiModelOption[]
  /** ISO-Zeitstempel des letzten erfolgreichen Modell-Abrufs */
  geminiModelsUpdatedAt: string | null
  /** Lokale Browser-Benachrichtigungen bei Radar-Treffern nach Prospekt-Import */
  radarNotificationsEnabled: boolean
}

export interface AppState {
  version: number
  recipes: Recipe[]
  /** Temporäre KI-generierte Vorschläge für den aktuellen Plan (noch nicht als Stammgericht gespeichert) */
  aiDraftRecipes: Recipe[]
  flyers: Record<SupermarketId, MarketFlyerState>
  leftovers: LeftoverItem[]
  radarItems: RadarItem[]
  preferences: PreferenceProfile
  cookingHistory: CookingHistoryEntry[]
  plannerConfig: PlannerConfig
  currentPlan: PlannedDay[]
  shoppingList: ShoppingListState
  settings: AppSettings
}
