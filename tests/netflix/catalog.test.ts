import { afterEach, describe, expect, it, vi } from 'vitest'
import { NetflixPageBridge } from '@/services/netflix/pageBridge'
import { buildCatalog, describeTrack, type RawTrack } from '@/services/netflix/trackCatalog'
import { defaultNetflixPair } from '@/services/netflix/NetflixAdapter'

const base = 'https://fixture.nflxvideo.net/'
const tracks = ['zh-Hans', 'zh-Hant', 'en', 'ko', 'en', 'ko', 'ja', 'ja', 'fr', 'es', 'es', 'th', 'th', 'id', 'id',
  'tr', 'da', 'hu', 'es-ES', 'hr', 'he', 'el', 'pl', 'fi', 'ar', 'ru', 'nb', 'uk', 'ms', 'cs', 'nl', 'fil', 'vi',
  'it', 'sv', 'pt-BR', 'pt', 'de', 'ro'].map((bcp47, i) => ({
    trackId: `track-${i}`, bcp47, trackType: [2, 3, 6, 9, 11, 13].includes(i) ? 'ASSISTIVE' : 'PRIMARY',
  }))
function withFile(i: number) {
  return { id: tracks[i].trackId, language: tracks[i].bcp47, trackType: tracks[i].trackType,
    downloadables: { webvtt: { urls: [`${base}${i}`] } } }
}
const bridge = new NetflixPageBridge()
function setup() {
  let selected = tracks[0] as RawTrack
  let movie = '1'
  const events: string[] = []
  const player = {
    getMovieId: () => movie,
    getTimedTextTrackList: () => tracks,
    getTimedTextTrack: () => selected,
    setTimedTextTrack: (t: RawTrack) => { events.push(String(t.trackId)); selected = t },
  }
  const videoPlayer = { getAllPlayerSessionIds: () => ['preview', 'current'], getVideoPlayerBySessionId: (id: string) =>
    id === 'preview' ? { getMovieId: () => '42' } : player }
  vi.stubGlobal('netflix', { appContext: { state: { playerApp: { getAPI: () => ({ videoPlayer }) } } } })
  bridge.start(window)
  const send = (textTracks: unknown[]) => JSON.parse(JSON.stringify({ result: { movieId: 1, textTracks } }))
  send([...tracks.slice(0, 6).map((_, i) => withFile(i)), ...[2, 4].map(i => ({ ...withFile(i), id: `unused-${i}` })),
    ...tracks.slice(15, 33).map((_, i) => ({ ...withFile(i + 15), id: `forced-${i}`, languageDescription: '關閉', isForcedNarrative: true }))])
  return { events, player, send, switchEpisode() { movie = '2' } }
}

describe('Netflix catalog and deferred text resources', () => {
  afterEach(() => { bridge.stop(); vi.useRealTimers(); vi.unstubAllGlobals() })
  it('matches the active session, distinguishes all 39 tracks, and merges responses without fetching', () => {
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    const { events, send } = setup()
    const catalog = bridge.getTracks('1')
    const full = catalog.filter(t => !t.isForced)
    expect(full).toHaveLength(39)
    expect(new Set(full.map(t => t.id)).size).toBe(39)
    expect(full.filter(t => t.availability === 'ready')).toHaveLength(6)
    expect(catalog.filter(t => t.isForced)).toHaveLength(18)
    expect(JSON.stringify(catalog)).not.toMatch(/track-\d|關閉|nflxvideo/)
    expect(defaultNetflixPair(catalog, 'netflix:en:cc:2', '').original).toBe('netflix:en:cc')
    send([withFile(7)])
    send([withFile(6)])
    expect(bridge.getTracks('1').filter(t => !t.isForced && t.availability === 'ready')).toHaveLength(8)
    expect(events).toEqual([])
    expect(fetch).not.toHaveBeenCalled()
  })
  it('keeps distinct variants, disables images and never guesses ambiguous matches', () => {
    const rows = buildCatalog([describeTrack({ language: 'en' }, [`${base}text`])!], [
      tracks[4], { ...tracks[4], trackId: 'second' }, { ...tracks[4], trackId: 'variant', variant: 'extended' },
      { ...tracks[6], isImageBased: true }, { ...tracks[0], isNoneTrack: true }, tracks[4],
    ])
    expect(rows.map(t => t.descriptor.availability)).toEqual(['waiting', 'waiting', 'waiting', 'image'])
    expect(rows[2].descriptor.label).toContain('extended')
    expect(defaultNetflixPair(rows.map(t => t.descriptor), 'netflix:ja:cc', '').original).toBe('netflix:en:full')
  })
  it('serializes user requests, restores the native selection and keeps both hydrated tracks', async () => {
    vi.useFakeTimers()
    const { events, send } = setup()
    const signal = new AbortController().signal
    const one = bridge.requestTrack('1', 'netflix:ja:cc', signal)
    const two = bridge.requestTrack('1', 'netflix:ja:full', signal)
    await vi.advanceTimersByTimeAsync(10)
    expect(events).toEqual(['track-6'])
    send([withFile(6)])
    await vi.advanceTimersByTimeAsync(200)
    send([withFile(7)])
    await vi.advanceTimersByTimeAsync(200)
    await Promise.all([one, two])
    expect(events).toEqual(['track-6', 'track-0', 'track-7', 'track-0'])
  })
  it.each(['manual', 'episode', 'abort', 'timeout'])('handles %s during a pending request', async reason => {
    vi.useFakeTimers()
    const { events, player, switchEpisode } = setup()
    const controller = new AbortController()
    const result = expect(bridge.requestTrack('1', 'netflix:fr:full', controller.signal)).rejects.toThrow()
    await vi.advanceTimersByTimeAsync(200)
    if (reason === 'manual') player.setTimedTextTrack(tracks[1])
    if (reason === 'episode') switchEpisode()
    if (reason === 'abort') controller.abort()
    await vi.advanceTimersByTimeAsync(16_000)
    await result
    expect(events).toEqual(reason === 'episode' ? ['track-8'] : ['track-8', reason === 'manual' ? 'track-1' : 'track-0'])
  })
  it('keeps a usable manifest when the player API disappears', async () => {
    setup()
    vi.stubGlobal('netflix', undefined)
    expect(bridge.getTracks('1').some(t => t.id === 'netflix:zh-Hant:full')).toBe(true)
    await expect(bridge.requestTrack('1', 'netflix:ja:cc', new AbortController().signal)).rejects.toThrow('Native track unavailable')
  })
})
