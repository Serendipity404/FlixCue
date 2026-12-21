import { describe, expect, it } from 'vitest'
import { readPlayback, readResolution } from '@/services/netflix/playback'
import { availableResolutions, qualityLabel, resolution } from '@/services/netflix/resolution'

describe('video resolution', () => {
  it.each([
    [3840, 2160, '4K'], [3840, 1600, '4K'], [2560, 1440, '2K'], [1920, 1080, '1080p'],
    [1920, 800, '800p'], [1280, 720, '720p'], [854, 480, '480p'], [608, 342, '342p'],
  ] as const)('describes %i × %i by its intrinsic size', (width, height, label) => {
    const size = resolution(width, height)!
    expect(size.label).toBe(label)
    expect(qualityLabel(size.key)).toBe(`${label} · ${width} × ${height}`)
  })

  it('ignores invalid dimensions and keeps distinct widths at equal heights', () => {
    expect(availableResolutions([
      { width: 0, height: 0 }, { width: NaN, height: 720 }, { width: 1280.5, height: 720 },
      { width: 720, height: 480 }, { width: 854, height: 480 }, { width: 854, height: 480 },
    ]).map(s => s.key)).toEqual(['854x480', '720x480'])
  })

  it('uses the player size only as a fallback and ignores the viewport', () => {
    const video = document.createElement('video')
    video.width = 3840
    video.height = 2160
    const player = { getMovieId: () => '1', getVideoSize: () => ({ width: 1280, height: 720 }) }
    expect(readResolution(video, player)).toBeUndefined()
    Object.defineProperty(video, 'readyState', { value: 1 })
    expect(readResolution(video, player)?.label).toBe('720p')
    Object.defineProperties(video, { videoWidth: { value: 960 }, videoHeight: { value: 540 } })
    expect(readResolution(video, player)?.label).toBe('540p')
  })

  it('lists only permitted sizes of the active segment and exposes no stream data in size options', () => {
    const permitted = { width: 1280, height: 720, bitrate: 3000, contentProfile: 'a', extra: 'ignored' }
    const playback = {
      currentSegment: { movieId: 2 },
      createFilteredVideoStreamListInternal: () => ({ filteredStreamList: [permitted, { ...permitted, bitrate: 1500 }] }),
      createFilteredVideoStreamList: () => [{ ...permitted, width: 3840, height: 2160 }],
    }
    const player = { getMovieId: () => '2', getInternalPlayer: () => ({ playback }) }
    const result = readPlayback(player, '2')
    expect(result?.sizes).toEqual([{ key: '1280x720', width: 1280, height: 720, label: '720p' }])
    expect(result?.streams[0]).not.toHaveProperty('extra')
    expect(readPlayback(player, '3')).toBeUndefined()
    playback.currentSegment.movieId = 1
    expect(readPlayback(player, '2')).toBeUndefined()
    expect(readPlayback({ getMovieId: () => '2' }, '2')).toBeUndefined()
  })
})
