import { describe, expect, it } from 'vitest'
import type { SubtitleTrack } from '@/models/subtitle'
import { NetflixTrackCache } from '@/services/netflix/NetflixTrackCache'

const sample: SubtitleTrack = {
  id: 'netflix:en:cc', language: 'en', label: 'English CC', format: 'vtt', source: 'netflix',
  cues: [{ id: '1', text: 'Sample', start: 1, end: 2 }],
}

describe('in-memory Netflix subtitle cache', () => {
  it('reuses the parsed timeline and evicts the least recently used entry first', () => {
    const cache = new NetflixTrackCache(2)
    cache.set('first', sample)
    cache.set('second', sample)
    expect(cache.get('first')).toBe(sample)
    cache.set('third', sample)
    expect(cache.size).toBe(2)
    expect(cache.get('second')).toBeUndefined()
    expect(cache.get('first')).toBe(sample)
    expect(new NetflixTrackCache().get('first')).toBeUndefined()
    cache.clear()
    expect(cache.size).toBe(0)
    expect(cache.get('first')).toBeUndefined()
  })

  it('bounds cue storage, including replacement, without evicting everything for an oversized track', () => {
    const cache = new NetflixTrackCache(12, 150)
    cache.set('first', sample)
    cache.set('first', sample)
    cache.set('second', sample)
    cache.set('oversized', { ...sample, cues: Array(20).fill(sample.cues[0]) })
    expect(cache.get('oversized')).toBeUndefined()
    expect(cache.size).toBe(2)
    cache.set('third', sample)
    expect(cache.get('first')).toBeUndefined()
    expect(cache.size).toBe(2)
    cache.clear()
    cache.set('fourth', sample)
    expect(cache.get('fourth')).toBe(sample)
  })

  it('does not keep missing identities, empty, local or translated tracks', () => {
    const cache = new NetflixTrackCache()
    cache.set('', sample)
    cache.set('empty', { ...sample, cues: [] })
    cache.set('local', { ...sample, source: 'local' })
    cache.set('translation', { ...sample, source: 'translation' })
    expect(cache.size).toBe(0)
  })
})
