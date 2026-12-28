import type { Schema } from '@google/genai'
import { SUPERMARKETS } from '../constants/markets'
import { createDemoFlyers } from '../data/demoData'
import type {
  GeminiModelId,
  GeminiModelOption,
  LeftoverItem,
  OfferItem,
  PlannerConfig,
  PreferenceProfile,
  Recipe,
  RecipeIngredient,
  SupermarketId,
} from '../types'
import { addDaysIso, createId, formatEuro, toIsoDate } from '../utils/dateAndFormat'
import {
  deduplicateOffers,
  inferCanonicalIngredientKey,
  normalizeAisleCategory,
  normalizeExtractedOffer,
  type RawExtractedOffer,
} from '../utils/offerNormalizer'

export const LARGE_PDF_THRESHOLD_BYTES = 15 * 1024 * 1024 // 15 MB
export const MAX_SUPPORTED_PDF_BYTES = 60 * 1024 * 1024 // 60 MB
export const GEMINI_MODELS_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models'

export type GeminiErrorCode = 'model_not_found' | 'auth' | 'quota' | 'network' | 'unknown'

export class GeminiApiError extends Error {
  readonly code: GeminiErrorCode
  readonly modelId?: string

  constructor(message: string, code: GeminiErrorCode, modelId?: string) {
    super(message)
    this.name = 'GeminiApiError'
    this.code = code
    this.modelId = modelId
  }
}

export interface RawGeminiApiModel {
  name?: string
  displayName?: string
  description?: string
  supportedGenerationMethods?: string[]
}

export interface GeminiRuntimeConfig {
  apiKey: string
  model: GeminiModelId
}

export interface PdfParseProgress {
  stage: 'reading' | 'splitting' | 'analyzing' | 'normalizing'
  percent: number
  message: string
  currentChunk?: number
  totalChunks?: number
}

export interface ParsedFlyerResult {
  market: SupermarketId
  sourceFileName: string
  validFrom: string
  validUntil: string
  offers: OfferItem[]
  parserMode: 'mock' | 'gemini'
  modelUsed?: GeminiModelId
  chunkCount?: number
  notice: string
}

export interface ConnectionTestResult {
  ok: boolean
  latencyMs: number
  model: GeminiModelId
  message: string
  errorCode?: GeminiErrorCode
}

export interface AiRecipeRequestContext {
  mode: 'variation' | 'discovery'
  config: PlannerConfig
  activeOffers: OfferItem[]
  leftovers: LeftoverItem[]
  stapleRecipes: Recipe[]
  allRecipes: Recipe[]
  preferences: PreferenceProfile
  excludedRecipeNames: string[]
}

export interface AIServiceInterface {
  isGeminiConfigured(config?: GeminiRuntimeConfig): boolean
  fetchAvailableModels(apiKey: string): Promise<GeminiModelOption[]>
  testConnection(config: GeminiRuntimeConfig): Promise<ConnectionTestResult>
  parseFlyerPdf(
    file: File,
    market: SupermarketId,
    config?: GeminiRuntimeConfig,
    onProgress?: (progress: PdfParseProgress) => void,
  ): Promise<ParsedFlyerResult>
  generateRecipeSuggestion(
    context: AiRecipeRequestContext,
    config: GeminiRuntimeConfig,
  ): Promise<Recipe | null>
}

// ==================== STRUCTURED OUTPUT SCHEMAS ====================

async function createFlyerResponseSchema(): Promise<Schema> {
  const { Type } = await import('@google/genai')
  return {
    type: Type.OBJECT,
    properties: {
      validFrom: {
        type: Type.STRING,
        description: 'Startdatum der Prospektgültigkeit im Format YYYY-MM-DD (falls erkennbar).',
        nullable: true,
      },
      validTo: {
        type: Type.STRING,
        description: 'Enddatum der Prospektgültigkeit im Format YYYY-MM-DD (falls erkennbar).',
        nullable: true,
      },
      offers: {
        type: Type.ARRAY,
        description:
          'Liste aller relevanten Lebensmittel-, Getränke- und Haushalts-Angebote (KEIN Non-Food wie Kleidung/Werkzeug/Spielzeug).',
        items: {
          type: Type.OBJECT,
          properties: {
            name: {
              type: Type.STRING,
              description:
                'Produktname auf Deutsch ohne Preis, z. B. "Brokkoli", "Nutella", "Penne Rigate".',
            },
            brand: {
              type: Type.STRING,
              description: 'Markenname falls vorhanden (z. B. "Ferrero", "Barilla", "Dallmayr"), sonst null.',
              nullable: true,
            },
            price: {
              type: Type.NUMBER,
              description: 'Aktueller Angebotspreis in Euro als Dezimalzahl (z. B. 1.19).',
            },
            regularPrice: {
              type: Type.NUMBER,
              description: 'Vorheriger Normalpreis/UVP in Euro falls angegeben, sonst null.',
              nullable: true,
            },
            unitOrAmount: {
              type: Type.STRING,
              description:
                'Packungsgröße oder Menge, z. B. "500 g", "1 kg", "450 g Glas", "1 Bund", "200 ml".',
            },
            normalizedCategory: {
              type: Type.STRING,
              enum: ['produce', 'bakery', 'dairy', 'protein', 'pantry', 'frozen', 'drinks_misc'],
              description:
                'Laufweg-Kategorie: produce (Obst/Gemüse), bakery (Backwaren), dairy (Kühlregal/Milch/Käse/Eier), protein (Veggie-Alternativen/Fleisch/Fisch), pantry (Trockensortiment/Konserven/Aufstriche/Öl), frozen (Tiefkühl), drinks_misc (Getränke/Kaffee/Haushalt).',
            },
            validFrom: {
              type: Type.STRING,
              description: 'Gültig ab YYYY-MM-DD (falls abweichend/erkennbar), sonst null.',
              nullable: true,
            },
            validTo: {
              type: Type.STRING,
              description: 'Gültig bis YYYY-MM-DD (falls abweichend/erkennbar), sonst null.',
              nullable: true,
            },
            store: {
              type: Type.STRING,
              description: 'Supermarkt-Kennung (aldi_sued, lidl, kaufland oder netto).',
            },
            isVegetarianLikely: {
              type: Type.BOOLEAN,
              description:
                'true wenn Produkt wahrscheinlich vegetarisch ist, false bei Fleisch/Wurst/Fisch/Gelatine.',
            },
          },
          required: [
            'name',
            'price',
            'unitOrAmount',
            'normalizedCategory',
            'store',
            'isVegetarianLikely',
          ],
        },
      },
    },
    required: ['offers'],
  }
}

async function createRecipeResponseSchema(): Promise<Schema> {
  const { Type } = await import('@google/genai')
  return {
    type: Type.OBJECT,
    properties: {
      name: {
        type: Type.STRING,
        description: 'Appetitlicher, familienfreundlicher deutscher Gerichtname.',
      },
      description: {
        type: Type.STRING,
        description: 'Kurze, alltagstaugliche Beschreibung (1-2 Sätze).',
      },
      variantOfId: {
        type: Type.STRING,
        description:
          'Nur bei mode=variation: exakte ID des zugrunde liegenden Stammgerichts, sonst null.',
        nullable: true,
      },
      variantNote: {
        type: Type.STRING,
        description:
          'Nur bei mode=variation: kurzer Hinweis wie "Variante von ... mit Brokkoli-Angebot", sonst null.',
        nullable: true,
      },
      aiReason: {
        type: Type.STRING,
        description:
          'Kurzer 1-Satz-Hinweis, welche Angebote und/oder offenen Reste gezielt genutzt werden.',
      },
      isVegetarian: { type: Type.BOOLEAN },
      prepTimeMin: {
        type: Type.NUMBER,
        description: 'Realistische Zubereitungszeit in Minuten (15-45).',
      },
      tags: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description:
          '3-5 passende Tags aus: Vegetarisch, 20 Min, One-Pot, Ofen, Günstig, Familienliebling, Meal-Prep, Pasta, Reis, Suppe, Pfanne, Salat, Mit Fleisch.',
      },
      ingredients: {
        type: Type.ARRAY,
        description:
          '4-7 alltagstaugliche Hauptzutaten (ohne Grundgewürze wie Salz/Pfeffer/Wasser) mit realistischen deutschen Supermarkt-Packungsgrößen.',
        items: {
          type: Type.OBJECT,
          properties: {
            name: { type: Type.STRING },
            amount: {
              type: Type.NUMBER,
              description: 'Benötigte Menge für die angefragte Personenanzahl.',
            },
            unit: {
              type: Type.STRING,
              description:
                'Standard-Einheit: g, ml, Stück, Bund, Dose, Packung, Glas oder Stangen.',
            },
            category: {
              type: Type.STRING,
              enum: ['produce', 'bakery', 'dairy', 'protein', 'pantry', 'frozen', 'drinks_misc'],
            },
            standardPackageSize: {
              type: Type.NUMBER,
              description:
                'Typische deutsche Supermarkt-Packungsgröße in derselben Einheit (z. B. Schmand 200, Sahne 200, Feta 200, Penne 500, Brokkoli 1).',
            },
            regularPackagePrice: {
              type: Type.NUMBER,
              description: 'Geschätzter Normalpreis einer Packung in Euro (z. B. 1.49).',
            },
            trackLeftover: {
              type: Type.BOOLEAN,
              description:
                'true für verderbliche Packungszutaten wie Schmand, Sahne, Feta, Spinat, Lauch, Frühlingszwiebeln, Kokosmilch.',
            },
            isAnchor: {
              type: Type.BOOLEAN,
              description: 'true für die 2-4 prägenden Hauptzutaten des Gerichts.',
            },
          },
          required: [
            'name',
            'amount',
            'unit',
            'category',
            'standardPackageSize',
            'regularPackagePrice',
            'trackLeftover',
            'isAnchor',
          ],
        },
      },
    },
    required: [
      'name',
      'description',
      'aiReason',
      'isVegetarian',
      'prepTimeMin',
      'tags',
      'ingredients',
    ],
  }
}

// ==================== DYNAMISCHE MODELL-ABFRAGE & FEHLERKLASSIFIZIERUNG ====================

const EXCLUDED_SPECIAL_MODEL_REGEX =
  /(?:^|[-_.\s/])(tts|live|veo)(?:$|[-_.\s/])|(audio|image|imagen|embedding|transcribe)/i

export function stripModelsPrefix(name: string): string {
  return name.trim().replace(/^models\//i, '').trim()
}

function parseGeminiVersion(id: string): number {
  const match = id.match(/gemini-(\d+(?:\.\d+)?)/i)
  if (!match) return 0
  const parsed = Number.parseFloat(match[1])
  return Number.isNaN(parsed) ? 0 : parsed
}

function getModelSortTier(id: string): number {
  const lower = id.toLowerCase()
  const isGemini = lower.startsWith('gemini-')
  const isFlash = /(?:^|[-_.])flash(?:$|[-_.])/.test(lower)
  const isLatest = /(?:^|[-_.])latest(?:$|[-_.])/.test(lower)
  const isPreviewOrExp = /(?:^|[-_.])(preview|exp|experimental)(?:$|[-_.])/.test(lower)

  if (isGemini && isFlash && isLatest) return 0
  if (isGemini && isFlash && !isPreviewOrExp) return 1
  if (isGemini && isFlash && isPreviewOrExp) return 2
  if (isGemini && isLatest) return 3
  if (isGemini && !isPreviewOrExp) return 4
  if (isGemini && isPreviewOrExp) return 5
  return 6
}

function isSnapshotOrDatedModel(id: string): boolean {
  return /(?:-\d{3,4}|-\d{2}-\d{2,4})$/.test(id)
}

function compareGeminiModels(a: GeminiModelOption, b: GeminiModelOption): number {
  const tierDiff = getModelSortTier(a.id) - getModelSortTier(b.id)
  if (tierDiff !== 0) return tierDiff

  const versionDiff = parseGeminiVersion(b.id) - parseGeminiVersion(a.id)
  if (versionDiff !== 0) return versionDiff

  const aIsLite = /(?:^|[-_.])lite(?:$|[-_.])/.test(a.id.toLowerCase())
  const bIsLite = /(?:^|[-_.])lite(?:$|[-_.])/.test(b.id.toLowerCase())
  if (aIsLite !== bIsLite) return aIsLite ? 1 : -1

  const aDated = isSnapshotOrDatedModel(a.id)
  const bDated = isSnapshotOrDatedModel(b.id)
  if (aDated !== bDated) return aDated ? 1 : -1

  return a.id.localeCompare(b.id)
}

export function filterAndSortGeminiModels(rawModels: RawGeminiApiModel[]): GeminiModelOption[] {
  const seen = new Set<string>()
  const filtered: GeminiModelOption[] = []

  for (const raw of rawModels) {
    if (!raw || typeof raw.name !== 'string') continue
    const methods = Array.isArray(raw.supportedGenerationMethods)
      ? raw.supportedGenerationMethods
      : []
    if (!methods.includes('generateContent')) continue

    const id = stripModelsPrefix(raw.name)
    if (!id || seen.has(id)) continue

    const displayName =
      typeof raw.displayName === 'string' && raw.displayName.trim() ? raw.displayName.trim() : id

    if (EXCLUDED_SPECIAL_MODEL_REGEX.test(id) || EXCLUDED_SPECIAL_MODEL_REGEX.test(displayName)) {
      continue
    }

    seen.add(id)
    const description =
      typeof raw.description === 'string' && raw.description.trim()
        ? raw.description.trim()
        : undefined
    filtered.push(description ? { id, displayName, description } : { id, displayName })
  }

  return filtered.sort(compareGeminiModels)
}

function extractHttpStatus(err: unknown): number | undefined {
  if (typeof err !== 'object' || err === null) return undefined
  const record = err as Record<string, unknown>
  if (typeof record.status === 'number') return record.status
  if (typeof record.statusCode === 'number') return record.statusCode
  if (typeof record.code === 'number') return record.code
  return undefined
}

export function detectGeminiErrorCode(err: unknown): GeminiErrorCode {
  if (err instanceof GeminiApiError) return err.code

  const status = extractHttpStatus(err)
  const raw = err instanceof Error ? err.message : String(err)
  const lower = raw.toLowerCase()

  if (
    status === 401 ||
    status === 403 ||
    lower.includes('api key not valid') ||
    lower.includes('api_key_invalid') ||
    lower.includes('permission_denied') ||
    lower.includes('401') ||
    lower.includes('403')
  ) {
    return 'auth'
  }

  if (
    status === 429 ||
    lower.includes('429') ||
    lower.includes('quota') ||
    lower.includes('resource_exhausted')
  ) {
    return 'quota'
  }

  if (
    status === 404 ||
    lower.includes('404') ||
    lower.includes('not_found') ||
    lower.includes('not found') ||
    lower.includes('does not exist') ||
    lower.includes('not supported for generatecontent')
  ) {
    return 'model_not_found'
  }

  if (
    lower.includes('failed to fetch') ||
    lower.includes('network') ||
    lower.includes('load failed') ||
    lower.includes('aborterror') ||
    lower.includes('aborted')
  ) {
    return 'network'
  }

  return 'unknown'
}

export function isGeminiModelNotFoundError(err: unknown): boolean {
  return detectGeminiErrorCode(err) === 'model_not_found'
}

export function toGeminiApiError(err: unknown, modelId?: string): GeminiApiError {
  if (err instanceof GeminiApiError) return err

  const code = detectGeminiErrorCode(err)
  const raw = err instanceof Error ? err.message : String(err)
  const cleanModel = modelId ? stripModelsPrefix(modelId) : ''

  switch (code) {
    case 'auth':
      return new GeminiApiError(
        'API-Key ungültig oder nicht berechtigt. Bitte prüfe deinen Key in Google AI Studio.',
        'auth',
        cleanModel || undefined,
      )
    case 'quota':
      return new GeminiApiError(
        'Gemini Kontingent / Rate-Limit erreicht. Bitte kurz warten oder in den Einstellungen ein anderes Flash-Modell wählen.',
        'quota',
        cleanModel || undefined,
      )
    case 'model_not_found':
      return new GeminiApiError(
        cleanModel
          ? `Das gespeicherte Gemini-Modell „${cleanModel}“ existiert nicht mehr (404). Bitte lade die verfügbaren Modelle in den Einstellungen neu.`
          : 'Das gespeicherte Gemini-Modell existiert nicht mehr (404). Bitte lade die verfügbaren Modelle in den Einstellungen neu.',
        'model_not_found',
        cleanModel || undefined,
      )
    case 'network':
      return new GeminiApiError(
        'Netzwerkfehler oder Zeitüberschreitung bei der Verbindung zur Google Gemini API. Bitte Internetverbindung prüfen.',
        'network',
        cleanModel || undefined,
      )
    default:
      return new GeminiApiError(
        `Gemini-Anfrage fehlgeschlagen: ${raw.slice(0, 160)}`,
        'unknown',
        cleanModel || undefined,
      )
  }
}

export async function fetchAvailableModels(apiKey: string): Promise<GeminiModelOption[]> {
  const trimmedKey = apiKey.trim()
  if (!trimmedKey) {
    throw new GeminiApiError('Bitte zuerst einen Gemini API-Key eingeben.', 'auth')
  }

  const allRawModels: RawGeminiApiModel[] = []
  let pageToken: string | undefined
  const maxPages = 5

  for (let page = 0; page < maxPages; page++) {
    const params = new URLSearchParams({
      key: trimmedKey,
      pageSize: '100',
    })
    if (pageToken) {
      params.set('pageToken', pageToken)
    }

    const url = `${GEMINI_MODELS_ENDPOINT}?${params.toString()}`
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null
    const timeoutId =
      controller !== null
        ? globalThis.setTimeout(() => controller.abort(), 15000)
        : null

    let response: Response
    try {
      response = await fetch(url, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
        },
        signal: controller?.signal,
      })
    } catch (err) {
      if (timeoutId !== null) globalThis.clearTimeout(timeoutId)
      throw toGeminiApiError(err)
    } finally {
      if (timeoutId !== null) globalThis.clearTimeout(timeoutId)
    }

    if (!response.ok) {
      let apiMsg = `HTTP ${response.status}`
      try {
        const errBody = (await response.json()) as {
          error?: { message?: string; status?: string }
        }
        const detail = [errBody.error?.status, errBody.error?.message].filter(Boolean).join(': ')
        if (detail) apiMsg = `${response.status} ${detail}`
      } catch {
        // Ignorieren, falls Antwort kein JSON ist
      }

      const syntheticErr = Object.assign(new Error(apiMsg), { status: response.status })
      throw toGeminiApiError(syntheticErr)
    }

    const data = (await response.json()) as {
      models?: RawGeminiApiModel[]
      nextPageToken?: string
    }

    if (Array.isArray(data.models)) {
      allRawModels.push(...data.models)
    }

    if (!data.nextPageToken) {
      break
    }
    pageToken = data.nextPageToken
  }

  return filterAndSortGeminiModels(allRawModels)
}

// ==================== HELPERS ====================

function uint8ArrayToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000
  const chunks: string[] = []
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize)
    chunks.push(String.fromCharCode(...slice))
  }
  return btoa(chunks.join(''))
}

async function splitPdfIntoBase64Chunks(
  file: File,
  onProgress?: (progress: PdfParseProgress) => void,
): Promise<{ chunks: string[]; pageCount: number }> {
  if (file.size > MAX_SUPPORTED_PDF_BYTES) {
    throw new Error(
      `Die PDF-Datei ist ${(file.size / (1024 * 1024)).toFixed(1)} MB groß (Maximum: 60 MB auf dem Smartphone). Bitte lade eine kleinere Prospekt-PDF hoch.`,
    )
  }

  onProgress?.({
    stage: 'reading',
    percent: 10,
    message: `Lese „${file.name}“ (${(file.size / (1024 * 1024)).toFixed(1)} MB)…`,
  })

  const arrayBuffer = await file.arrayBuffer()

  if (file.size <= LARGE_PDF_THRESHOLD_BYTES) {
    const bytes = new Uint8Array(arrayBuffer)
    return { chunks: [uint8ArrayToBase64(bytes)], pageCount: 0 }
  }

  // Große PDF (> 15 MB): clientseitig mit pdf-lib in handliche Seiten-Pakete aufteilen
  onProgress?.({
    stage: 'splitting',
    percent: 18,
    message: `Große PDF (${(file.size / (1024 * 1024)).toFixed(1)} MB) – teile Seiten lokal auf…`,
  })

  const { PDFDocument } = await import('pdf-lib')
  let sourceDoc: Awaited<ReturnType<typeof PDFDocument.load>>
  try {
    sourceDoc = await PDFDocument.load(arrayBuffer, { ignoreEncryption: true })
  } catch {
    throw new Error(
      'Die große PDF-Datei konnte nicht lokal aufgeteilt werden (evtl. passwortgeschützt). Bitte eine kleinere oder ungeschützte Prospekt-PDF verwenden.',
    )
  }

  const pageCount = sourceDoc.getPageCount()
  // Ziel: ca. 7-8 MB pro Abschnitt, max 10 Seiten pro Abschnitt
  const estimatedPagesPerChunk = Math.max(
    4,
    Math.min(10, Math.floor((pageCount * 7.5 * 1024 * 1024) / file.size)),
  )

  const chunks: string[] = []
  for (let start = 0; start < pageCount; start += estimatedPagesPerChunk) {
    const end = Math.min(pageCount, start + estimatedPagesPerChunk)
    const subDoc = await PDFDocument.create()
    const indices = Array.from({ length: end - start }, (_, idx) => start + idx)
    const copied = await subDoc.copyPages(sourceDoc, indices)
    for (const page of copied) {
      subDoc.addPage(page)
    }
    const subBytes = await subDoc.save()
    chunks.push(uint8ArrayToBase64(subBytes))
  }

  return { chunks, pageCount }
}

function parseJsonSafe<T>(text: string | undefined): T | null {
  if (!text) return null
  const cleaned = text
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
  try {
    return JSON.parse(cleaned) as T
  } catch {
    return null
  }
}

// ==================== MOCK FALLBACK DATA ====================

const MOCK_EXTRA_OFFERS: Record<
  SupermarketId,
  Omit<OfferItem, 'id' | 'validFrom' | 'validUntil'>[]
> = {
  aldi_sued: [
    {
      market: 'aldi_sued',
      store: 'aldi_sued',
      name: 'Frischer Lauch / Porree',
      unitOrAmount: '2 Stangen',
      normalizedCategory: 'produce',
      isVegetarianLikely: true,
      title: 'Frischer Lauch / Porree (2 Stangen)',
      normalizedKey: 'lauch',
      keywords: ['lauch', 'porree'],
      price: 0.89,
      regularPrice: 1.29,
      packageSize: 2,
      packageUnit: 'Stangen',
      unitText: '2 Stangen',
      category: 'produce',
    },
    {
      market: 'aldi_sued',
      store: 'aldi_sued',
      name: 'Käse-Tortellini',
      brand: 'Cucina Nobile',
      unitOrAmount: '500 g',
      normalizedCategory: 'dairy',
      isVegetarianLikely: true,
      title: 'Cucina Nobile Käse-Tortellini (500 g)',
      normalizedKey: 'tortellini',
      keywords: ['tortellini', 'pasta'],
      price: 1.39,
      regularPrice: 1.99,
      packageSize: 500,
      packageUnit: 'g',
      unitText: '500 g Packung',
      category: 'dairy',
    },
  ],
  lidl: [
    {
      market: 'lidl',
      store: 'lidl',
      name: 'Freiland-Eier Größe M',
      unitOrAmount: '10 Stück',
      normalizedCategory: 'dairy',
      isVegetarianLikely: true,
      title: 'Freiland-Eier Größe M (10 Stück)',
      normalizedKey: 'eier',
      keywords: ['eier', 'freilandeier'],
      price: 1.79,
      regularPrice: 2.39,
      packageSize: 10,
      packageUnit: 'Stück',
      unitText: '10er Pack',
      category: 'dairy',
    },
    {
      market: 'lidl',
      store: 'lidl',
      name: 'Weizen-Tortilla Wraps',
      brand: 'Snack Day',
      unitOrAmount: '6 Stück',
      normalizedCategory: 'bakery',
      isVegetarianLikely: true,
      title: 'Snack Day Weizen-Tortilla Wraps (6 Stück)',
      normalizedKey: 'wraps',
      keywords: ['wraps', 'tortilla'],
      price: 1.19,
      regularPrice: 1.59,
      packageSize: 1,
      packageUnit: 'Packung',
      unitText: '370 g Packung',
      category: 'bakery',
    },
  ],
  kaufland: [
    {
      market: 'kaufland',
      store: 'kaufland',
      name: 'Krönung Filterkaffee',
      brand: 'Jacobs',
      unitOrAmount: '500 g',
      normalizedCategory: 'drinks_misc',
      isVegetarianLikely: true,
      title: 'Jacobs Krönung Filterkaffee (500 g)',
      normalizedKey: 'kaffee',
      keywords: ['kaffee', 'jacobs', 'filterkaffee'],
      price: 4.79,
      regularPrice: 7.29,
      packageSize: 500,
      packageUnit: 'g',
      unitText: '500 g Packung',
      category: 'drinks_misc',
    },
  ],
  netto: [
    {
      market: 'netto',
      store: 'netto',
      name: 'Pesto alla Genovese',
      brand: 'Barilla',
      unitOrAmount: '190 g Glas',
      normalizedCategory: 'pantry',
      isVegetarianLikely: true,
      title: 'Barilla Pesto alla Genovese (190 g Glas)',
      normalizedKey: 'pesto',
      keywords: ['pesto', 'barilla'],
      price: 1.99,
      regularPrice: 3.29,
      packageSize: 190,
      packageUnit: 'g',
      unitText: '190 g Glas',
      category: 'pantry',
    },
  ],
}

// ==================== GEMINI + OFFLINE FALLBACK SERVICE ====================

class GeminiAIService implements AIServiceInterface {
  isGeminiConfigured(config?: GeminiRuntimeConfig): boolean {
    return Boolean(config?.apiKey && config.apiKey.trim().length >= 10)
  }

  async fetchAvailableModels(apiKey: string): Promise<GeminiModelOption[]> {
    return fetchAvailableModels(apiKey)
  }

  async testConnection(config: GeminiRuntimeConfig): Promise<ConnectionTestResult> {
    const started = performance.now()
    const cleanModel = stripModelsPrefix(config.model)
    if (!config.apiKey.trim()) {
      return {
        ok: false,
        latencyMs: 0,
        model: cleanModel,
        message: 'Bitte zuerst einen Gemini API-Key eingeben.',
        errorCode: 'auth',
      }
    }
    if (!cleanModel) {
      return {
        ok: false,
        latencyMs: 0,
        model: '',
        message: 'Bitte zuerst verfügbare Modelle laden und ein Gemini-Modell auswählen.',
        errorCode: 'model_not_found',
      }
    }

    try {
      const { GoogleGenAI } = await import('@google/genai')
      const ai = new GoogleGenAI({ apiKey: config.apiKey.trim() })
      const response = await ai.models.generateContent({
        model: cleanModel,
        contents: 'Antworte nur mit: OK',
        config: {
          maxOutputTokens: 16,
          temperature: 0,
        },
      })
      const latencyMs = Math.round(performance.now() - started)
      const reply = (response.text ?? '').trim()
      return {
        ok: true,
        latencyMs,
        model: cleanModel,
        message: `Verbindung erfolgreich (${latencyMs} ms · ${cleanModel}${reply ? ` · „${reply.slice(0, 20)}“` : ''}).`,
      }
    } catch (err) {
      const apiErr = toGeminiApiError(err, cleanModel)
      return {
        ok: false,
        latencyMs: Math.round(performance.now() - started),
        model: cleanModel,
        message: apiErr.message,
        errorCode: apiErr.code,
      }
    }
  }

  async parseFlyerPdf(
    file: File,
    market: SupermarketId,
    config?: GeminiRuntimeConfig,
    onProgress?: (progress: PdfParseProgress) => void,
  ): Promise<ParsedFlyerResult> {
    const today = toIsoDate()

    // Fallback: Kein API-Key eingetragen -> sauberer Demo-/Offline-Modus
    if (!this.isGeminiConfigured(config)) {
      onProgress?.({
        stage: 'analyzing',
        percent: 45,
        message: `Offline-/Demo-Modus: Simuliere Auswertung für ${SUPERMARKETS[market].name}…`,
      })
      await new Promise((resolve) => setTimeout(resolve, 550))

      const validFrom = today
      const validUntil = addDaysIso(today, 6)
      const demoBase = createDemoFlyers(today)[market].offers
      const extras = MOCK_EXTRA_OFFERS[market] ?? []

      const offers: OfferItem[] = [
        ...demoBase.map((item) => ({
          ...item,
          id: createId(`demo_${market}`),
          name: item.name ?? item.title.split('(')[0].trim(),
          unitOrAmount: item.unitOrAmount ?? item.unitText,
          normalizedCategory: item.category,
          store: market,
          validFrom,
          validTo: validUntil,
          validUntil,
          isVegetarianLikely: item.isVegetarianLikely ?? item.category !== 'protein',
        })),
        ...extras.map((item) => ({
          ...item,
          id: createId(`demo_extra_${market}`),
          validFrom,
          validTo: validUntil,
          validUntil,
        })),
      ]

      onProgress?.({
        stage: 'normalizing',
        percent: 100,
        message: `${offers.length} Demo-Angebote vorbereitet.`,
      })

      return {
        market,
        sourceFileName: file.name,
        validFrom,
        validUntil,
        offers,
        parserMode: 'mock',
        notice: `Demo-/Offline-Modus aktiv (kein Gemini API-Key hinterlegt). ${offers.length} Beispiel-Angebote für ${SUPERMARKETS[market].name} vorbereitet.`,
      }
    }

    // Echter multimodaler Gemini PDF-Import
    const cleanModel = stripModelsPrefix(config!.model)
    if (!cleanModel) {
      throw new GeminiApiError(
        'Kein Gemini-Modell ausgewählt. Bitte lade die verfügbaren Modelle in den Einstellungen neu.',
        'model_not_found',
      )
    }

    const { chunks } = await splitPdfIntoBase64Chunks(file, onProgress)
    const { GoogleGenAI } = await import('@google/genai')
    const flyerSchema = await createFlyerResponseSchema()
    const ai = new GoogleGenAI({ apiKey: config!.apiKey.trim() })
    const marketName = SUPERMARKETS[market].name

    const allExtracted: OfferItem[] = []
    let detectedValidFrom: string | null = null
    let detectedValidUntil: string | null = null

    const systemInstruction = `Du extrahierst strukturierte Wochenangebote aus deutschen Supermarkt-Prospekten (${marketName}).
WICHTIGE REGELN:
1. Extrahiere AUSSCHLIESSLICH Lebensmittel, Getränke, Grundnahrungsmittel, Backwaren, Kühl-/TK-Ware, Gewürze, Kaffee/Tee, Öle und Brotaufstriche.
2. IGNORIERE KOMPLETT alle Non-Food-Artikel: Kleidung, Schuhe, Werkzeug, Garten, Elektronik, Spielzeug, Dekoration, Haushaltsgeräte, Blumen, Baumarkt, Drogerie-Kosmetik, Tiernahrung.
3. Heutiges Datum zur Jahres-Orientierung: ${today}. Gib validFrom und validTo als YYYY-MM-DD an.
4. Nutze für store immer exakt "${market}".
5. Gib realistische, saubere Produktnamen auf Deutsch an (ohne Werbefloskeln wie "AKTION" oder "KNÜLLER").`

    for (let i = 0; i < chunks.length; i++) {
      const chunkNum = i + 1
      const basePercent = 25 + Math.round((i / chunks.length) * 65)
      onProgress?.({
        stage: 'analyzing',
        percent: basePercent,
        currentChunk: chunkNum,
        totalChunks: chunks.length,
        message:
          chunks.length > 1
            ? `Gemini analysiert Prospekt-Abschnitt ${chunkNum} von ${chunks.length} (${marketName})…`
            : `Gemini analysiert Lebensmittel-Angebote für ${marketName}…`,
      })

      try {
        const response = await ai.models.generateContent({
          model: cleanModel,
          contents: [
            {
              role: 'user',
              parts: [
                {
                  inlineData: {
                    mimeType: 'application/pdf',
                    data: chunks[i],
                  },
                },
                {
                  text: `Extrahiere alle relevanten Lebensmittel- und Getränkeangebote aus diesem ${marketName}-Prospekt (Abschnitt ${chunkNum}/${chunks.length}). Ignoriere Non-Food komplett.`,
                },
              ],
            },
          ],
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: flyerSchema,
            temperature: 0.1,
          },
        })

        const parsed = parseJsonSafe<{
          validFrom?: string | null
          validTo?: string | null
          offers?: RawExtractedOffer[]
        }>(response.text)

        if (parsed?.validFrom && !detectedValidFrom) {
          detectedValidFrom = parsed.validFrom
        }
        if (parsed?.validTo && !detectedValidUntil) {
          detectedValidUntil = parsed.validTo
        }

        const rawOffers = Array.isArray(parsed?.offers) ? parsed.offers : []
        for (const raw of rawOffers) {
          const normalized = normalizeExtractedOffer(
            {
              ...raw,
              validFrom: raw.validFrom || parsed?.validFrom || detectedValidFrom,
              validTo: raw.validTo || parsed?.validTo || detectedValidUntil,
            },
            market,
            today,
          )
          if (normalized) {
            allExtracted.push(normalized)
          }
        }
      } catch (err) {
        throw toGeminiApiError(err, cleanModel)
      }
    }

    onProgress?.({
      stage: 'normalizing',
      percent: 96,
      message: 'Bereinige Dubletten und normalisiere Kategorien…',
    })

    const deduped = deduplicateOffers(allExtracted)
    const finalValidFrom = deduped[0]?.validFrom ?? detectedValidFrom ?? today
    const finalValidUntil = deduped[0]?.validUntil ?? detectedValidUntil ?? addDaysIso(today, 6)

    onProgress?.({
      stage: 'normalizing',
      percent: 100,
      message: `${deduped.length} Lebensmittel-Angebote erkannt.`,
    })

    return {
      market,
      sourceFileName: file.name,
      validFrom: finalValidFrom,
      validUntil: finalValidUntil,
      offers: deduped,
      parserMode: 'gemini',
      modelUsed: cleanModel,
      chunkCount: chunks.length,
      notice: `${deduped.length} Lebensmittel-Angebote für ${marketName} mit ${cleanModel} extrahiert.`,
    }
  }

  async generateRecipeSuggestion(
    context: AiRecipeRequestContext,
    config: GeminiRuntimeConfig,
  ): Promise<Recipe | null> {
    if (!this.isGeminiConfigured(config)) {
      return null
    }

    const cleanModel = stripModelsPrefix(config.model)
    if (!cleanModel) {
      throw new GeminiApiError(
        'Kein Gemini-Modell ausgewählt. Bitte lade die verfügbaren Modelle in den Einstellungen neu.',
        'model_not_found',
      )
    }

    const { GoogleGenAI } = await import('@google/genai')
    const recipeSchema = await createRecipeResponseSchema()
    const ai = new GoogleGenAI({ apiKey: config.apiKey.trim() })

    // Präferenzprofil sauber für den Prompt aufbereiten
    const likedTags = Object.entries(context.preferences.tagScores)
      .filter(([, score]) => score > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([k]) => k)
    const dislikedTags = Object.entries(context.preferences.tagScores)
      .filter(([, score]) => score < 0)
      .sort((a, b) => a[1] - b[1])
      .slice(0, 6)
      .map(([k]) => k)

    const likedIngredients = Object.entries(context.preferences.ingredientScores)
      .filter(([, score]) => score > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([k]) => k)
    const dislikedIngredients = Object.entries(context.preferences.ingredientScores)
      .filter(([, score]) => score < 0)
      .sort((a, b) => a[1] - b[1])
      .slice(0, 8)
      .map(([k]) => k)

    const likedDishes = context.allRecipes
      .filter((r) => r.rating === 'up')
      .map((r) => `${r.name} (ID: ${r.id})`)
      .slice(0, 10)
    const dislikedDishes = context.allRecipes
      .filter((r) => r.rating === 'down')
      .map((r) => r.name)
      .slice(0, 10)

    const offersSummary = context.activeOffers
      .filter((o) => (!context.config.vegetarianOnly ? true : o.isVegetarianLikely !== false))
      .slice(0, 22)
      .map(
        (o) =>
          `- ${o.name ?? o.title} (${o.unitOrAmount ?? o.unitText}, ${formatEuro(o.price)} bei ${SUPERMARKETS[o.market].name})`,
      )
      .join('\n')

    const leftoversSummary =
      context.leftovers.length > 0
        ? context.leftovers
            .map((l) => `- ${l.amount} ${l.unit} ${l.name}${l.note ? ` (${l.note})` : ''}`)
            .join('\n')
        : 'Keine offenen Reste'

    const staplesSummary = context.stapleRecipes
      .filter((r) => !context.config.vegetarianOnly || r.isVegetarian)
      .slice(0, 14)
      .map(
        (r) =>
          `- [ID: ${r.id}] ${r.name} (Anker-Zutaten: ${r.anchorIngredients.join(', ')})`,
      )
      .join('\n')

    const maxTimeConstraint = context.config.selectedTags.includes('20 Min')
      ? 'Maximal 20 Minuten Zubereitungszeit!'
      : 'Alltagstauglich (ca. 15–35 Minuten).'

    const modePrompt =
      context.mode === 'variation'
        ? `AUFGABE: Erstelle EINE „Ähnliche Variante“ eines vorhandenen Stammgerichts aus der Liste unten, die gezielt aktuelle Wochenangebote und/oder offene Reste aufgreift (z. B. ein Gemüse/Käse gegen ein günstiges Angebotsprodukt austauschen).
Gib unbedingt die passende "variantOfId" aus der Stammgerichte-Liste und eine kurze "variantNote" an.`
        : `AUFGABE: Erstelle EIN frisches Gericht „Neu zum Entdecken“, das NICHT bereits in den vorhandenen oder ausgeschlossenen Gerichten vorkommt, gezielt aktuelle Top-Angebote + offene Reste nutzt und familienfreundlich im deutschen Alltag kochbar ist.`

    const prompt = `${modePrompt}

RAHMENBEDINGUNGEN:
- Portionen: ${context.config.servings} Personen (alle Zutatenmengen exakt für ${context.config.servings} Portionen berechnen!)
- Ernährung: ${context.config.vegetarianOnly ? 'STRIKT VEGETARISCH (kein Fleisch, kein Fisch, keine Wurst!)' : 'Gemischt erlaubt (vegetarisch oder mit Fleisch/Fisch)'}
- Zeit & Stil-Filter: ${maxTimeConstraint}${context.config.selectedTags.length > 0 ? ` Gewünschte Tags: ${context.config.selectedTags.join(', ')}.` : ''}

AKTUELLE WOCHENANGEBOTE (bevorzugt nutzen!):
${offersSummary || 'Keine Angebote geladen'}

OFFENE RESTE IM KÜHLSCHRANK (wenn sinnvoll direkt mitverwerten!):
${leftoversSummary}

VORHANDENE STAMMGERICHTE (als Basis für Varianten):
${staplesSummary}

PERSÖNLICHES LERNPROFIL (Daumen hoch / runter):
- Gemochte Gerichte: ${likedDishes.join(', ') || 'keine'}
- Gemochte Tags: ${likedTags.join(', ') || 'keine'}
- Gemochte Zutaten: ${likedIngredients.join(', ') || 'keine'}
- NICHT GEMOCHTE Gerichte (ähnliches vermeiden!): ${dislikedDishes.join(', ') || 'keine'}
- NEGATIV BEWERTETE Tags (vermeiden!): ${dislikedTags.join(', ') || 'keine'}
- NEGATIV BEWERTETE Zutaten (strikt ausschließen!): ${dislikedIngredients.join(', ') || 'keine'}

BEREITS GEPLANTE ODER ABGELEHNTE GERICHTE (NICHT wiederholen!):
${context.excludedRecipeNames.join(', ') || 'keine'}`

    try {
      const response = await ai.models.generateContent({
        model: cleanModel,
        contents: prompt,
        config: {
          systemInstruction:
            'Du bist ein alltagstauglicher deutscher Familienkoch und Einkaufs-Optimierer. Antworte ausschließlich mit dem vorgegebenen JSON-Schema. Verwende realistische deutsche Zutaten und Standard-Packungsgrößen von Aldi Süd & Lidl.',
          responseMimeType: 'application/json',
          responseSchema: recipeSchema,
          temperature: 0.7,
        },
      })

      const parsed = parseJsonSafe<{
        name: string
        description: string
        variantOfId?: string | null
        variantNote?: string | null
        aiReason?: string
        isVegetarian: boolean
        prepTimeMin: number
        tags: string[]
        ingredients: {
          name: string
          amount: number
          unit: string
          category: string
          standardPackageSize: number
          regularPackagePrice: number
          trackLeftover: boolean
          isAnchor: boolean
        }[]
      }>(response.text)

      if (!parsed || !parsed.name || !Array.isArray(parsed.ingredients) || parsed.ingredients.length === 0) {
        return null
      }

      const ingredients: RecipeIngredient[] = parsed.ingredients
        .filter((ing) => ing.name && ing.amount > 0)
        .map((ing) => {
          const normalizedKey = inferCanonicalIngredientKey(ing.name)
          const unit = (ing.unit || 'g').trim()
          const pkgSize = Math.max(0.25, Number(ing.standardPackageSize) || Number(ing.amount) || 1)
          const regPrice = Math.max(0.39, Number(ing.regularPackagePrice) || 1.49)
          return {
            name: ing.name.trim(),
            normalizedKey,
            amount: Math.max(0.25, Number(ing.amount)),
            unit,
            category: normalizeAisleCategory(ing.category),
            standardPackageSize: pkgSize,
            standardPackageUnit: unit,
            regularPackagePrice: Math.round(regPrice * 100) / 100,
            trackLeftover: Boolean(ing.trackLeftover),
            isAnchor: Boolean(ing.isAnchor),
          }
        })

      if (ingredients.length === 0) return null

      const isVegetarian = context.config.vegetarianOnly ? true : Boolean(parsed.isVegetarian)
      const tags = Array.from(
        new Set([
          ...(Array.isArray(parsed.tags) ? parsed.tags : []),
          isVegetarian ? 'Vegetarisch' : 'Mit Fleisch',
        ]),
      ).slice(0, 6)

      const anchors = ingredients
        .filter((i) => i.isAnchor)
        .map((i) => i.normalizedKey)

      const validVariantOfId =
        context.mode === 'variation' &&
        parsed.variantOfId &&
        context.stapleRecipes.some((r) => r.id === parsed.variantOfId)
          ? parsed.variantOfId
          : undefined

      return {
        id: createId(context.mode === 'variation' ? 'ai_var' : 'ai_disc'),
        name: parsed.name.trim(),
        description: parsed.description?.trim() || 'KI-Vorschlag passend zu deinen Angeboten und Resten.',
        kind: context.mode,
        variantOfId: validVariantOfId,
        variantNote:
          context.mode === 'variation'
            ? parsed.variantNote?.trim() || 'KI-Variante eines deiner Stammgerichte'
            : undefined,
        aiGenerated: true,
        aiReason: parsed.aiReason?.trim() || undefined,
        isVegetarian,
        prepTimeMin: Math.max(10, Math.min(60, Math.round(Number(parsed.prepTimeMin) || 25))),
        baseServings: context.config.servings,
        tags,
        anchorIngredients: anchors.length > 0 ? anchors : [ingredients[0].normalizedKey],
        ingredients,
        lastCookedDate: null,
        rating: null,
      }
    } catch (err) {
      throw toGeminiApiError(err, cleanModel)
    }
  }
}

export const aiService: AIServiceInterface = new GeminiAIService()
