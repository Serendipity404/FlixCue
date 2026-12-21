import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ProfileRanges, NetflixPlayback, VideoEngine } from '@/services/netflix/playback'
import { readPlayback } from '@/services/netflix/playback'
import { QualityController, chooseResolution, rangesForSize } from '@/services/netflix/qualityControl'
import { resolution } from '@/services/netflix/resolution'

const hd = resolution(1280, 720)!
const fhd = resolution(1920, 1080)!
const uhd = resolution(3840, 2160)!
const native: ProfileRanges[] = ['one', 'two'].map(profile => ({ profile, ranges: [{ min: 10, max: 500 }] }))
const streams = [
  { ...hd, bitrate: 10, contentProfile: 'one' },
  { ...fhd, bitrate: 20, contentProfile: 'one' },
  { ...fhd, bitrate: 30, contentProfile: 'one' },
  { ...fhd, bitrate: 10, contentProfile: 'two' },
  { ...uhd, bitrate: 500, contentProfile: 'two' },
]

function scenario() {
  const filter: VideoEngine['videoStreamFilter'] = { bitrateFiltersByViewable: { 1: native }, defaultBitrateFilters: native }
  const write = vi.fn((ranges: ProfileRanges[], id: number | string) => {
    filter.bitrateFiltersByViewable[id] = ranges
    filter.defaultBitrateFilters = ranges
  })
  const restore = vi.fn((id: string | number) => write(native, id))
  const restart = vi.fn()
  const playback: NetflixPlayback = {
    ase: { videoStreamFilter: filter, setVideoBitrateRanges: write }, currentSegment: { movieId: 1 },
    createFilteredVideoStreamList: () => streams, playbackStreamManager: {},
    createVideoBitrateRanges: () => structuredClone(native), setVideoBitrateRangesForViewable: restore,
    restartStreaming: restart,
  }
  const player = { getMovieId: () => 1, getInternalPlayer: () => ({ playback }) }
  const catalog = readPlayback(player, '1')!
  const video = { paused: false, readyState: 4 }
  const controller = new QualityController()
  return { controller, catalog, video, filter, playback, write, restore, restart }
}

afterEach(() => vi.useRealTimers())

describe('quality preferences and allowed profiles', () => {
  it('uses the closest lower available tier without changing the saved preference', () => {
    const { catalog } = scenario()
    expect(chooseResolution(catalog.sizes, 'highest')).toEqual(uhd)
    expect(chooseResolution(catalog.sizes, 'auto')).toBeUndefined()
    expect(chooseResolution(catalog.sizes, '2560x1440')).toEqual(fhd)
    expect(chooseResolution(catalog.sizes, '854x480')).toBeUndefined()
  })
  it('keeps same-size encodings without filling gaps or allowing excluded and ambiguous rates', () => {
    const list = [...streams, { ...fhd, bitrate: 900, contentProfile: 'one' }, { ...fhd, bitrate: 20, contentProfile: 'one' }]
    const ranges = rangesForSize(list, native, fhd)
    expect(ranges).toEqual([
      { profile: 'one', ranges: [{ min: 20, max: 20 }, { min: 30, max: 30 }] },
      { profile: 'two', ranges: [{ min: 10, max: 10 }] },
    ])
    expect(rangesForSize([...list, { ...hd, bitrate: 20, contentProfile: 'one' }], native, fhd)?.[0].ranges)
      .toEqual([{ min: 30, max: 30 }])
    expect(rangesForSize(streams, [], hd)).toBeUndefined()
    expect(rangesForSize(streams, native, uhd)?.[0].ranges).toEqual([])
  })
})

describe('quality controller', () => {
  it('confirms only on actual resize and refreshes once per request, including rapid changes', () => {
    const { controller, catalog, video, restart, filter, restore } = scenario()
    expect(controller.update(catalog, 'highest', hd, video)).toMatchObject({ mode: 'switching', target: uhd })
    expect(controller.update(catalog, 'highest', hd, video).mode).toBe('switching')
    expect(controller.update(catalog, 'highest', uhd, video).mode).toBe('selected')
    expect(restart).toHaveBeenCalledTimes(1)
    expect(controller.update(catalog, '2560x1440', uhd, video)).toMatchObject({ target: fhd })
    expect(controller.update(catalog, hd.key, uhd, video)).toMatchObject({ target: hd })
    expect(restart).toHaveBeenCalledTimes(3)
    expect(controller.update(catalog, 'auto', hd, video).mode).toBe('auto')
    expect(restore).toHaveBeenCalledTimes(3)
    expect(filter.defaultBitrateFilters).toBe(native)
    expect(filter.bitrateFiltersByViewable[1]).toBe(native)
  })
  it('uses the native filtered stream identities through rebuffer, then removes its own selector', () => {
    const { controller, catalog, video, playback, write, filter, restart } = scenario()
    const allowed = streams.slice()
    playback.createFilteredVideoStreamListInternal = () => ({ filteredStreamList: allowed })
    const manager = playback.playbackStreamManager!
    manager.updateASE = () => write([
      { profile: 'one', ranges: [{ min: 20, max: 30 }] },
      { profile: 'two', ranges: [{ min: 10, max: 10 }] },
    ], 1)
    restart.mockImplementation(manager.updateASE)
    controller.update(catalog, fhd.key, hd, video)
    const select = manager.createFilteredVideoStreamListOverride!
    expect(select()?.[0]).toBe(streams[1])
    allowed.splice(1, 1)
    expect(select()).toEqual([streams[2], streams[3]])
    expect(controller.update(catalog, fhd.key, fhd, video).mode).toBe('selected')
    playback.currentSegment = { movieId: 2 }
    expect(select()).toBeUndefined()
    controller.release()
    expect(manager.createFilteredVideoStreamListOverride).toBeUndefined()
    expect(filter.defaultBitrateFilters).toBe(native)
  })

  it('preserves the next episode default and skips unnecessary refreshes', () => {
    const { controller, catalog, video, restart, filter, playback } = scenario()
    controller.update(catalog, 'highest', uhd, video)
    expect(restart).not.toHaveBeenCalled()
    const next = structuredClone(native)
    playback.currentSegment = { movieId: 2 }
    filter.defaultBitrateFilters = filter.bitrateFiltersByViewable[2] = next
    controller.release()
    expect(filter.defaultBitrateFilters).toBe(next)
    expect(filter.bitrateFiltersByViewable[1]).toBe(native)
    expect(filter.bitrateFiltersByViewable[2]).toBe(next)
    expect(controller.update(catalog, 'highest', hd, video).mode).toBe('unavailable')
  })
  it.each(['buffering', 'timeout', 'refresh error', 'setter error'])('restores once on %s and never loops', reason => {
    vi.useFakeTimers()
    const { controller, catalog, video, filter, restart, write } = scenario()
    if (reason === 'buffering') video.readyState = 2
    if (reason === 'refresh error') restart.mockImplementation(() => { throw new Error('failed') })
    if (reason === 'setter error') write.mockImplementationOnce(() => { throw new Error('unavailable') })
    controller.update(catalog, 'highest', hd, video)
    vi.advanceTimersByTime(reason === 'buffering' ? 13_000 : 21_000)
    expect(controller.update(catalog, 'highest', hd, video).mode).toBe('fallback')
    expect(filter.defaultBitrateFilters).toBe(native)
    expect(filter.bitrateFiltersByViewable[1]).toBe(native)
    const calls = write.mock.calls.length
    controller.update(catalog, 'highest', hd, video)
    expect(write).toHaveBeenCalledTimes(calls)
    expect(restart.mock.calls.length).toBeLessThanOrEqual(1)
  })
  it('releases the previous episode even if the internal segment changes before navigation', () => {
    const { controller, catalog, video, filter, playback, restore } = scenario()
    controller.update(catalog, 'highest', uhd, video)
    playback.currentSegment = { movieId: 2 }
    expect(controller.update(undefined, 'highest', uhd, video).mode).toBe('unavailable')
    expect(filter.bitrateFiltersByViewable[1]).toBe(native)
    expect(filter.defaultBitrateFilters).toBe(native)
    controller.release()
    expect(restore).toHaveBeenCalledTimes(1)
  })
  it('does not count paused time as buffering', () => {
    vi.useFakeTimers()
    const { controller, catalog, video } = scenario()
    video.paused = true
    video.readyState = 2
    controller.update(catalog, 'highest', hd, video)
    vi.advanceTimersByTime(65_000)
    expect(controller.update(catalog, 'highest', hd, video).mode).toBe('switching')
  })
  it('leaves existing and later external settings alone', () => {
    const { controller, catalog, video, filter, playback, write, restore } = scenario()
    playback.playbackStreamManager!.createFilteredVideoStreamListOverride = () => []
    expect(controller.update(catalog, 'highest', fhd, video).mode).toBe('external')
    expect(write).not.toHaveBeenCalled()
    playback.playbackStreamManager = {}
    controller.update(catalog, hd.key, fhd, video)
    const external: ProfileRanges[] = []
    filter.bitrateFiltersByViewable[1] = external
    expect(controller.update(catalog, hd.key, hd, video).mode).toBe('external')
    controller.release()
    expect(restore).not.toHaveBeenCalled()
    expect(filter.bitrateFiltersByViewable[1]).toBe(external)
  })
  it('never applies without native reset and avoids applying when no equal or lower tier exists', () => {
    const { controller, catalog, video, playback, write } = scenario()
    expect(controller.update(catalog, '854x480', hd, video).mode).toBe('fallback')
    delete playback.setVideoBitrateRangesForViewable
    expect(controller.update(catalog, 'highest', hd, video).mode).toBe('unavailable')
    expect(write).not.toHaveBeenCalled()
  })
})
