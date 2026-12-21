import { describe, expect, it } from 'vitest'
import type { SubtitleTrack } from '@/models/subtitle'
import { getCurrentBilingualCue } from '@/services/subtitles/timing'
import { mergeSubtitleTracks } from '@/services/subtitles/trackMerger'

function track(id: string, cues: SubtitleTrack['cues']): SubtitleTrack {
  return {
    id,
    label: id,
    language: id,
    source: id === 'original' ? 'netflix' : 'local',
    format: 'srt',
    cues,
  }
}

describe('subtitle timing and merge', () => {
  const original = track('original', [
    { id: 'o1', start: 0, end: 2, text: 'One' },
    { id: 'o2', start: 3, end: 5, text: 'Two' },
  ])
  const translation = track('translation', [
    { id: 't1', start: 0.2, end: 1.8, text: '一' },
    { id: 't2', start: 3.1, end: 4.8, text: '二' },
  ])

  it('pairs cues by overlap and applies independent offsets', () => {
    const merged = mergeSubtitleTracks(original, translation, {
      originalOffsetMs: 100,
      translationOffsetMs: -100,
    })
    expect(merged.filter(cue => cue.original && cue.translation)).toHaveLength(2)
    expect(getCurrentBilingualCue(merged, 1.9)?.translation).toBeUndefined()
    expect(merged[0].original?.start).toBe(0.1)
    expect(merged[0].translation?.start).toBe(0.1)
    expect(merged[0].translation?.text).toBe('一')
  })

  it('uses the start-inclusive and end-exclusive current cue boundary', () => {
    const merged = mergeSubtitleTracks(original, translation)
    expect(getCurrentBilingualCue(merged, 0)?.original?.id).toBe('o1')
    expect(getCurrentBilingualCue(merged, 2)).toBeUndefined()
    expect(getCurrentBilingualCue(merged, 3.5)?.translation?.text).toBe('二')
  })

  it('keeps every translation change, including overlapping lines and unpaired tails', () => {
    const split = track('split', [
      { id: 'a', start: 0, end: 1, text: 'A' },
      { id: 'b', start: 0.75, end: 2.5, text: 'B' },
    ])
    const merged = mergeSubtitleTracks(original, split, { mergeGapMs: 0 })
    expect(getCurrentBilingualCue(merged, 0.4)?.translation?.text).toBe('A')
    expect(getCurrentBilingualCue(merged, 0.9)?.translation?.text).toBe('A\nB')
    expect(getCurrentBilingualCue(merged, 1)?.translation?.text).toBe('B')
    expect(getCurrentBilingualCue(merged, 2.25)?.original).toBeUndefined()
    expect(getCurrentBilingualCue(merged, 2.25)?.translation?.text).toBe('B')
    expect(getCurrentBilingualCue(merged, 2.5)).toBeUndefined()
  })

  it('looks up translations even when the original track is missing', () => {
    const merged = mergeSubtitleTracks(undefined, translation)
    expect(getCurrentBilingualCue(merged, 0.1)).toBeUndefined()
    expect(getCurrentBilingualCue(merged, 0.2)?.translation?.text).toBe('一')
    expect(getCurrentBilingualCue(merged, 1.8)).toBeUndefined()
    expect(getCurrentBilingualCue(merged, NaN)).toBeUndefined()
  })

  it('can leave a cue unpaired when it exceeds the merge gap', () => {
    const farTranslation = track('far', [{ id: 't', start: 20, end: 21, text: 'far' }])
    const merged = mergeSubtitleTracks(original, farTranslation, { mergeGapMs: 100 })
    expect(merged[0].translation).toBeUndefined()
  })
})
