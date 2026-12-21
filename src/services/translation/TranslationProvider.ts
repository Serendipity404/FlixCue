import type {
  SubtitleCue,
  SubtitleTrack,
  TranslationRequest,
  TranslationResponse,
} from '@/models/subtitle'
import type { TranslationSettings } from '@/models/settings'
import { createTranslationCacheKey, TranslationCache } from './TranslationCache'

export interface TranslationProvider {
  readonly id: string
  readonly label: string
  translate(request: TranslationRequest, signal?: AbortSignal): Promise<TranslationResponse>
}

export type FetchLike = typeof fetch

export class HttpTranslationProvider implements TranslationProvider {
  readonly id: string
  readonly label: string

  constructor(
    private readonly config: Pick<TranslationSettings, 'providerId' | 'endpoint' | 'apiKey' | 'model'>,
    private readonly requestFetch: FetchLike = (url, init) => fetch(url, init),
  ) {
    this.id = config.providerId || 'custom-http'
    this.label = 'Custom HTTP translation service'
  }

  async translate(request: TranslationRequest, signal?: AbortSignal): Promise<TranslationResponse> {
    const endpoint = this.config.endpoint.trim()
    if (!endpoint) throw new Error('Configure a translation endpoint before using translation mode.')
    let url: URL
    try {
      url = new URL(endpoint)
    } catch {
      throw new Error('The translation endpoint is not a valid URL.')
    }
    const loopback = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)
    if (url.username || url.password || (url.protocol !== 'https:' && !(url.protocol === 'http:' && loopback))) {
      throw new Error('Translation endpoint must use HTTPS or loopback HTTP.')
    }

    const timeout = AbortSignal.timeout(30000)
    const response = await this.requestFetch(url, {
      method: 'POST', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      headers: {
        'Content-Type': 'application/json',
        ...(this.config.apiKey ? { Authorization: `Bearer ${this.config.apiKey}` } : {}),
      },
      body: JSON.stringify({
        sourceLanguage: request.sourceLanguage,
        targetLanguage: request.targetLanguage,
        model: request.model || this.config.model || undefined,
        texts: request.cues.map((cue) => cue.text),
      }),
    })
    if (!response.ok) {
      throw new Error(`Translation service returned HTTP ${response.status}.`)
    }

    let body: unknown
    try {
      body = await response.json()
    } catch {
      throw new Error('Translation service returned invalid JSON.')
    }
    const translations = extractTranslations(body)
    if (translations.some(value => !value.trim())) throw new Error('Translation contains empty text.')
    if (translations.length !== request.cues.length) {
      throw new Error(`Translation service returned ${translations.length} items for ${request.cues.length} cues.`)
    }
    return {
      translations,
      providerId: this.id,
      model: request.model || this.config.model || undefined,
    }
  }
}

function extractTranslations(body: unknown): string[] {
  if (Array.isArray(body)) return body.map(value => typeof value === 'string' ? value : '')
  if (!body || typeof body !== 'object') return []
  const record = body as Record<string, unknown>
  if (Array.isArray(record.translations)) return extractTranslations(record.translations)
  if (Array.isArray(record.data)) {
    return record.data.map((item) => {
      if (typeof item === 'string') return item
      if (item && typeof item === 'object') {
        const value = item as Record<string, unknown>
        return String(value.translation ?? value.text ?? value.translatedText ?? '')
      }
      return ''
    })
  }
  if (Array.isArray(record.choices)) {
    return record.choices.map((item) => {
      if (!item || typeof item !== 'object') return ''
      const choice = item as Record<string, unknown>
      const message = choice.message
      if (message && typeof message === 'object') {
        return String((message as Record<string, unknown>).content ?? '')
      }
      return String(choice.text ?? '')
    })
  }
  return []
}

export async function translateTrack(
  sourceTrack: SubtitleTrack,
  settings: TranslationSettings,
  cache: TranslationCache,
  provider: TranslationProvider = new HttpTranslationProvider(settings),
  signal?: AbortSignal,
): Promise<SubtitleTrack> {
  const translations = new Map<string, string>()
  const pending = new Map<string, SubtitleCue>()
  const model = settings.model.trim()
  const sourceLanguage = settings.sourceLanguage || sourceTrack.language
  const keyFor = (cue: SubtitleCue) => createTranslationCacheKey(sourceLanguage, settings.targetLanguage, cue.text,
    JSON.stringify([provider.id, settings.endpoint, model]))

  for (const cue of sourceTrack.cues) {
    const key = keyFor(cue)
    const cached = cache.get(key)
    if (cached !== undefined) translations.set(key, cached)
    else pending.set(key, cue)
  }

  const queue = [...pending.values()]
  const batchSize = Math.max(1, Math.min(100, Math.floor(settings.batchSize || 20)))
  for (let index = 0; index < queue.length; index += batchSize) {
    signal?.throwIfAborted()
    const cues = queue.slice(index, index + batchSize)
    const response = await provider.translate({
      sourceLanguage, targetLanguage: settings.targetLanguage, cues, model,
    }, signal)
    signal?.throwIfAborted()
    for (const [cueIndex, text] of response.translations.entries()) {
      const key = keyFor(cues[cueIndex])
      translations.set(key, text.trim())
    }
    cache.setMany(cues.map(cue => [keyFor(cue), translations.get(keyFor(cue))!]))
  }

  return {
    id: `translation:${provider.id}:${sourceTrack.id}:${settings.targetLanguage}`,
    label: `${settings.targetLanguage} translation`,
    language: settings.targetLanguage,
    source: 'translation',
    format: 'unknown',
    cues: sourceTrack.cues
      .map((cue) => ({
        ...cue,
        id: `translation-${cue.id}`,
        text: translations.get(keyFor(cue)) ?? '',
        sourceId: `translation:${provider.id}`,
      }))
      .filter((cue) => cue.text.length > 0),
    metadata: {
      providerId: provider.id,
      sourceTrackId: sourceTrack.id,
    },
  }
}
