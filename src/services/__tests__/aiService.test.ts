import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  fetchAvailableModels,
  filterAndSortGeminiModels,
  GEMINI_MODELS_ENDPOINT,
  GeminiApiError,
  isGeminiModelNotFoundError,
  stripModelsPrefix,
  toGeminiApiError,
  type RawGeminiApiModel,
} from '../aiService'

describe('aiService dynamic Gemini model discovery', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('strips the models/ prefix cleanly', () => {
    expect(stripModelsPrefix('models/gemini-2.5-flash')).toBe('gemini-2.5-flash')
    expect(stripModelsPrefix('gemini-flash-latest')).toBe('gemini-flash-latest')
    expect(stripModelsPrefix('  MODELS/gemini-2.5-pro  ')).toBe('gemini-2.5-pro')
  })

  it('filters to generateContent models and excludes specialized media/embedding/live models', () => {
    const raw: RawGeminiApiModel[] = [
      {
        name: 'models/gemini-2.5-flash',
        displayName: 'Gemini 2.5 Flash',
        supportedGenerationMethods: ['generateContent', 'countTokens'],
      },
      {
        name: 'models/gemini-2.5-flash-preview-tts',
        displayName: 'Gemini 2.5 Flash TTS',
        supportedGenerationMethods: ['generateContent'],
      },
      {
        name: 'models/gemini-2.0-flash-live-001',
        displayName: 'Gemini 2.0 Flash Live',
        supportedGenerationMethods: ['generateContent', 'bidiGenerateContent'],
      },
      {
        name: 'models/gemini-2.5-flash-native-audio-dialog',
        displayName: 'Gemini 2.5 Flash Native Audio',
        supportedGenerationMethods: ['generateContent'],
      },
      {
        name: 'models/gemini-2.5-flash-image',
        displayName: 'Gemini 2.5 Flash Image',
        supportedGenerationMethods: ['generateContent'],
      },
      {
        name: 'models/gemini-embedding-001',
        displayName: 'Gemini Embedding',
        supportedGenerationMethods: ['embedContent', 'generateContent'],
      },
      {
        name: 'models/veo-2.0-generate-001',
        displayName: 'Veo 2',
        supportedGenerationMethods: ['generateContent'],
      },
      {
        name: 'models/gemini-2.5-flash-transcribe',
        displayName: 'Gemini Transcribe',
        supportedGenerationMethods: ['generateContent'],
      },
      {
        name: 'models/text-embedding-004',
        displayName: 'Text Embedding 004',
        supportedGenerationMethods: ['embedContent'],
      },
      {
        name: 'models/gemini-no-generate-method',
        displayName: 'Without generateContent',
        supportedGenerationMethods: ['countTokens'],
      },
      {
        name: 'models/gemini-2.5-pro',
        displayName: 'Gemini 2.5 Pro',
        supportedGenerationMethods: ['generateContent'],
      },
    ]

    const result = filterAndSortGeminiModels(raw)
    expect(result.map((m) => m.id)).toEqual(['gemini-2.5-flash', 'gemini-2.5-pro'])
    expect(result[0].displayName).toBe('Gemini 2.5 Flash')
  })

  it('sorts flash-latest aliases and gemini-*-flash models to the top', () => {
    const raw: RawGeminiApiModel[] = [
      {
        name: 'models/gemma-3-27b-it',
        displayName: 'Gemma 3 27B',
        supportedGenerationMethods: ['generateContent'],
      },
      {
        name: 'models/gemini-2.5-pro',
        displayName: 'Gemini 2.5 Pro',
        supportedGenerationMethods: ['generateContent'],
      },
      {
        name: 'models/gemini-2.0-flash',
        displayName: 'Gemini 2.0 Flash',
        supportedGenerationMethods: ['generateContent'],
      },
      {
        name: 'models/gemini-2.5-flash-lite',
        displayName: 'Gemini 2.5 Flash-Lite',
        supportedGenerationMethods: ['generateContent'],
      },
      {
        name: 'models/gemini-3-flash-preview',
        displayName: 'Gemini 3 Flash Preview',
        supportedGenerationMethods: ['generateContent'],
      },
      {
        name: 'models/gemini-pro-latest',
        displayName: 'Gemini Pro Latest',
        supportedGenerationMethods: ['generateContent'],
      },
      {
        name: 'models/gemini-2.5-flash',
        displayName: 'Gemini 2.5 Flash',
        supportedGenerationMethods: ['generateContent'],
      },
      {
        name: 'models/gemini-flash-lite-latest',
        displayName: 'Gemini Flash-Lite Latest',
        supportedGenerationMethods: ['generateContent'],
      },
      {
        name: 'models/gemini-flash-latest',
        displayName: 'Gemini Flash Latest',
        supportedGenerationMethods: ['generateContent'],
      },
    ]

    const sortedIds = filterAndSortGeminiModels(raw).map((m) => m.id)
    expect(sortedIds).toEqual([
      'gemini-flash-latest',
      'gemini-flash-lite-latest',
      'gemini-2.5-flash',
      'gemini-2.5-flash-lite',
      'gemini-2.0-flash',
      'gemini-3-flash-preview',
      'gemini-pro-latest',
      'gemini-2.5-pro',
      'gemma-3-27b-it',
    ])
  })

  it('fetches paginated models from the v1beta/models endpoint', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            models: [
              {
                name: 'models/gemini-2.5-pro',
                displayName: 'Gemini 2.5 Pro',
                supportedGenerationMethods: ['generateContent'],
              },
              {
                name: 'models/gemini-2.5-flash-preview-tts',
                displayName: 'TTS',
                supportedGenerationMethods: ['generateContent'],
              },
            ],
            nextPageToken: 'page-2',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            models: [
              {
                name: 'models/gemini-flash-latest',
                displayName: 'Gemini Flash Latest',
                supportedGenerationMethods: ['generateContent'],
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )

    const models = await fetchAvailableModels('AIzaTestKey12345')

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(String(fetchMock.mock.calls[0][0])).toContain(
      `${GEMINI_MODELS_ENDPOINT}?key=AIzaTestKey12345`,
    )
    expect(String(fetchMock.mock.calls[1][0])).toContain('pageToken=page-2')
    expect(models.map((m) => m.id)).toEqual(['gemini-flash-latest', 'gemini-2.5-pro'])
  })

  it('throws typed GeminiApiError for empty keys and HTTP 401/403 responses', async () => {
    await expect(fetchAvailableModels('   ')).rejects.toMatchObject({
      name: 'GeminiApiError',
      code: 'auth',
    })

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: { status: 'PERMISSION_DENIED', message: 'API key not valid' },
        }),
        { status: 403, headers: { 'Content-Type': 'application/json' } },
      ),
    )

    await expect(fetchAvailableModels('AIzaInvalidKey123')).rejects.toMatchObject({
      name: 'GeminiApiError',
      code: 'auth',
    })
  })

  it('detects 404 model-not-found errors and returns German guidance pointing to Settings', () => {
    const sdk404 = Object.assign(
      new Error('models/gemini-1.5-flash is not found for API version v1beta'),
      { status: 404 },
    )
    const wrapped = toGeminiApiError(sdk404, 'models/gemini-1.5-flash')

    expect(wrapped).toBeInstanceOf(GeminiApiError)
    expect(wrapped.code).toBe('model_not_found')
    expect(isGeminiModelNotFoundError(wrapped)).toBe(true)
    expect(isGeminiModelNotFoundError(sdk404)).toBe(true)
    expect(wrapped.message).toContain('gemini-1.5-flash')
    expect(wrapped.message).toContain('404')
    expect(wrapped.message).toContain('Einstellungen')
  })
})
