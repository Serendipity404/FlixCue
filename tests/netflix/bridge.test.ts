import { afterEach, describe, expect, it, vi } from 'vitest'
import { defaultNetflixPair, DOM_TRACK } from '@/services/netflix/NetflixAdapter'
import { NetflixPageBridge, readTextManifest } from '@/services/netflix/pageBridge'
import type { SubtitleTrackDescriptor } from '@/models/subtitle'

function track(language: string, type = 'full'): SubtitleTrackDescriptor {
  return { id: `netflix:${language}:${type}`, language, label: language, isForced: type === 'forced', source: 'netflix' }
}

const base = 'https://fixture.nflxvideo.net/'
function manifest(urls: string[]) {
  return { result: { movieId: 1, textTracks: [{
    language: 'en', trackType: 'ASSISTIVE',
    downloadables: { 'imsc1.1': { urls: urls.map(url => ({ url })) } },
  }] } }
}

describe('Netflix track selection', () => {
  it('uses English CC and simplified Chinese ahead of unrelated languages and forced tracks', () => {
    const tracks = [track('en', 'forced'), track('th'), track('zh-Hant'), track('zh-Hans', 'cc'), track('en', 'cc')]
    expect(defaultNetflixPair(tracks, '', '')).toEqual({ original: 'netflix:en:cc', translation: 'netflix:zh-Hans:cc' })
    tracks.push(track('en'))
    expect(defaultNetflixPair(tracks, '', '').original).toBe('netflix:en:full')
    expect(defaultNetflixPair(tracks, 'netflix:th:full', 'netflix:zh-Hant:full')).toEqual({
      original: 'netflix:th:full', translation: 'netflix:zh-Hant:full',
    })
  })

  it('keeps the preferred languages when an episode has only the other full or CC version', () => {
    const tracks = [track('en'), track('ja', 'forced'), track('ja', 'cc'), track('fr'), track('zh-Hant')]
    expect(defaultNetflixPair(tracks, 'netflix:ja:full', 'netflix:fr:cc')).toEqual({
      original: 'netflix:ja:cc', translation: 'netflix:fr:full',
    })
    expect(defaultNetflixPair(tracks, 'netflix:ja:cc', 'netflix:ja:full')).toEqual({
      original: 'netflix:ja:cc', translation: 'netflix:zh-Hant:full',
    })
    expect(defaultNetflixPair([track('ja', 'forced'), track('en')], 'netflix:ja:full', '').original).toBe('netflix:en:full')
  })

  it('leaves the sole Chinese track available when the original is local', () => {
    expect(defaultNetflixPair([track('zh-Hans')], '', '', false)).toEqual({ original: '', translation: 'netflix:zh-Hans:full' })
    expect(defaultNetflixPair([track('zh-Hans')], '', '').translation).toBe('')
  })

  it('falls back to visible text without silently selecting a forced track', () => {
    const forced = track('en', 'forced')
    const live = { ...track('und'), id: DOM_TRACK }
    expect(defaultNetflixPair([forced, live], '', '')).toEqual({ original: DOM_TRACK, translation: '' })
    expect(defaultNetflixPair([forced], '', '').original).toBe('')
    expect(defaultNetflixPair([forced], forced.id, '').original).toBe(forced.id)
  })
})

describe('Netflix text bridge', () => {
  const bridge = new NetflixPageBridge()
  afterEach(() => {
    bridge.stop()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('filters hosts, protocols, image tracks and malformed input', () => {
    const input = manifest([`${base}one`, 'http://www.netflix.com/text', 'https://netflix.com.example.org/',
      'https://unrelated.example.org', 'https://www.netflix.com:4000/text'])
    const item = input.result.textTracks[0]
    input.result.textTracks.push(Object.assign({}, item, { isImageBased: true }))
    const data = readTextManifest(input)!
    expect(data.resources).toHaveLength(1)
    expect(data.resources[0].urls).toEqual([`${base}one`])
    expect(readTextManifest({ result: { textTracks: 'invalid' } })).toBeUndefined()
  })

  it('preserves JSON.parse behavior, only fetches on demand and tries other mirrors', async () => {
    const parse = window.JSON.parse
    const fetch = vi.fn().mockResolvedValueOnce(new Response('bad profile')).mockResolvedValueOnce(new Response('WEBVTT\n'))
    vi.stubGlobal('fetch', fetch)
    bridge.start(window)
    const input = manifest([`${base}one`, `${base}two`])
    expect(window.JSON.parse(JSON.stringify(input))).toEqual(input)
    expect(window.JSON.parse('{"n":3}', (k, v) => k === 'n' ? v + 1 : v)).toEqual({ n: 4 })
    expect(() => window.JSON.parse('{')).toThrow()
    expect(fetch).not.toHaveBeenCalled()
    expect(JSON.stringify(bridge.getTracks('1'))).not.toContain(base)
    const payload = await bridge.load('1', 'netflix:en:cc', new AbortController().signal)
    expect(payload.raw).toBe('WEBVTT\n')
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(fetch.mock.calls[1][1]).toMatchObject({ credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer' })
    bridge.stop()
    expect(window.JSON.parse).toBe(parse)
    expect(bridge.getTracks('1')).toEqual([])
  })

  it('retries a transient failure once and respects cancellation before another fetch', async () => {
    vi.useFakeTimers()
    const fetch = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(new Response('<tt></tt>'))
    vi.stubGlobal('fetch', fetch)
    bridge.start(window)
    window.JSON.parse(JSON.stringify(manifest([`${base}one`])))
    const controller = new AbortController()
    const attempt = vi.fn()
    const result = bridge.load('1', 'netflix:en:cc', controller.signal, attempt)
    await vi.advanceTimersByTimeAsync(850)
    expect(attempt.mock.calls).toEqual([[1], [2]])
    expect((await result).raw).toEqual('<tt></tt>')
    controller.abort()
    await expect(bridge.load('1', 'netflix:en:cc', controller.signal)).rejects.toMatchObject({ name: 'AbortError' })
    expect(fetch).toHaveBeenCalledTimes(2)
  })
})
