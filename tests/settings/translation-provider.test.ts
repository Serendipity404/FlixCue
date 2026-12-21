import { describe, expect, it, vi } from 'vitest'
import { defaultSettings } from '@/storage/settingsStore'
import { HttpTranslationProvider, translateTrack } from '@/services/translation/TranslationProvider'
import { TranslationCache } from '@/services/translation/TranslationCache'
import type { SubtitleTrack } from '@/models/subtitle'

const source: SubtitleTrack = {
  id: 'fixture', source: 'local', format: 'vtt', language: 'en', label: 'Sample',
  cues: ['First', 'Second', 'First'].map((text, i) => ({ id: `${i}`, start: i, end: i + 1, text })),
}
const config = { ...defaultSettings().translationService, batchSize: 1, endpoint: 'https://example.org/translate' }

describe('translation provider', () => {
  it('batches unique texts, preserves timing and caches translations per model and service', async () => {
    const cache = new TranslationCache(false)
    const fetcher = vi.fn(async (_url: unknown, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body))
      expect(Object.keys(body).sort()).toEqual(['sourceLanguage', 'targetLanguage', 'texts'])
      expect(init).toMatchObject({ method: 'POST', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer' })
      expect(body.texts).toHaveLength(1)
      return Response.json({ translations: [body.texts[0] === 'First' ? '一' : '二'] })
    })
    const provider = new HttpTranslationProvider(config, fetcher)
    const result = await translateTrack(source, config, cache, provider)
    expect(result.cues.map(c => [c.start, c.end, c.text])).toEqual([[0, 1, '一'], [1, 2, '二'], [2, 3, '一']])
    await translateTrack(source, config, cache, provider)
    expect(fetcher).toHaveBeenCalledTimes(2)
    const other = { ...config, endpoint: 'https://example.org/other' }
    await translateTrack(source, other, cache, new HttpTranslationProvider(other, fetcher))
    expect(fetcher).toHaveBeenCalledTimes(4)
  })

  it('rejects insecure remote URLs before making a request', async () => {
    const fetcher = vi.fn()
    const service = new HttpTranslationProvider({ ...config, endpoint: 'http://example.org' }, fetcher)
    await expect(translateTrack(source, config, new TranslationCache(false), service)).rejects.toThrow(/HTTPS/)
    expect(fetcher).not.toHaveBeenCalled()
  })

  it.each([[], [null], ['  '], ['extra', 'item']])('rejects an incomplete or invalid response (case %#)', async (...translations) => {
    const service = new HttpTranslationProvider(config, async () => Response.json({ translations }))
    const cache = new TranslationCache(false)
    await expect(translateTrack(source, config, cache, service)).rejects.toThrow(/Translation/)
    expect(cache.size).toBe(0)
  })

  it('does not cache a response arriving after an episode switch', async () => {
    const controller = new AbortController()
    const service = new HttpTranslationProvider(config, async () => {
      controller.abort()
      return Response.json({ translations: ['一'] })
    })
    const cache = new TranslationCache(false)
    await expect(translateTrack(source, config, cache, service, controller.signal)).rejects.toMatchObject({ name: 'AbortError' })
    expect(cache.size).toBe(0)
  })
})
