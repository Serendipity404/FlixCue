import type { QualityPreference } from '@/models/settings'
import type { PlaybackCatalog, ProfileRanges, StreamManager, VideoEngine, VideoStream } from './playback'
import { preferenceSize, type Resolution } from './resolution'

export interface QualityStatus {
  mode: 'unavailable' | 'external' | 'auto' | 'switching' | 'selected' | 'fallback'
  target?: Resolution
  message: string
}
export const unavailable: QualityStatus = { mode: 'unavailable', message: '播放器暂不支持手动选档，实际画质由 Netflix 调节。' }
const external: QualityStatus = { mode: 'external', message: '播放器已有其他选流设置，已停止控制画质。' }
const automatic: QualityStatus = { mode: 'auto', message: 'Netflix 根据网络状况自动调整。' }

export function chooseResolution(sizes: Resolution[], preference: QualityPreference) {
  if (preference === 'auto') return
  if (preference === 'highest') return sizes[0]
  const limit = preferenceSize(preference)
  if (!limit) return
  return sizes.find(s => s.key === preference) ?? sizes.find(s => s.width * s.height <= limit.width * limit.height)
}

// The engine applies bitrate ranges per encoding profile. Discrete ranges avoid
// admitting a different size or a filtered-out intermediate bitrate by accident.
export function rangesForSize(streams: VideoStream[], allowed: ProfileRanges[], target: Resolution) {
  const selected = new Map<string, Set<number>>()
  for (const s of streams) {
    if (s.width !== target.width || s.height !== target.height) continue
    if (typeof s.contentProfile !== 'string' || !(s.bitrate > 0) || !Number.isFinite(s.bitrate)) continue
    const profile = allowed.find(item => item.profile === s.contentProfile)
    if (!profile?.ranges.some(r => r.min <= s.bitrate && s.bitrate <= r.max)) continue
    if (streams.some(other => other.contentProfile === s.contentProfile && other.bitrate === s.bitrate &&
      (other.width !== s.width || other.height !== s.height))) continue
    const rates = selected.get(s.contentProfile) ?? new Set<number>()
    rates.add(s.bitrate)
    selected.set(s.contentProfile, rates)
  }
  if (!selected.size) return
  return allowed.map(({ profile }) => ({ profile, ranges: [...(selected.get(profile) ?? [])]
    .sort((a, b) => a - b).map(rate => ({ min: rate, max: rate })) }))
}

interface Selection {
  playback: PlaybackCatalog['playback']
  engine: VideoEngine
  id: string | number
  ranges: ProfileRanges[]
  original: ProfileRanges[]
  target: Resolution
  manager?: StreamManager
  select?: () => VideoStream[] | undefined
}

// On rebuffer Netflix rebuilds its ranges through the native manual selector.
// Re-evaluate the allowed list each time. The manager needs its own objects by
// identity, so never return the projected descriptors used in the settings UI.
function attachSelector(selection: Selection) {
  const { playback, id, ranges, target } = selection
  const manager = playback.playbackStreamManager
  if (!manager?.updateASE || !playback.createFilteredVideoStreamListInternal) return
  selection.manager = manager
  selection.select = () => {
    try {
      if (playback.currentSegment?.movieId !== id) return
      const allowed = playback.createFilteredVideoStreamListInternal?.(id).filteredStreamList
      const matches = allowed?.filter(s => s.width === target.width && s.height === target.height &&
        ranges.some(r => r.profile === s.contentProfile && r.ranges.some(rate => rate.min === s.bitrate)))
      return matches?.length ? matches : undefined
    } catch { return undefined }
  }
  manager.createFilteredVideoStreamListOverride = selection.select
}

function sameRanges(a: ProfileRanges[] | undefined, b: ProfileRanges[]) {
  return !!a && a.length === b.length && a.every((profile, i) => profile.profile === b[i].profile &&
    profile.ranges.length === b[i].ranges.length && profile.ranges.every((range, j) =>
      range.min === b[i].ranges[j].min && range.max === b[i].ranges[j].max))
}

function owns({ engine, id, ranges, select, manager }: Selection) {
  const active = engine.videoStreamFilter.bitrateFiltersByViewable[id]
  if (select && manager?.createFilteredVideoStreamListOverride !== select) return false
  if (active === ranges) return true
  // updateASE may combine consecutive selected bitrates into a single range.
  return !!select && !!active && active.length === ranges.length && ranges.every(entry => {
    const native = active.find(r => r.profile === entry.profile)?.ranges
    return native && entry.ranges.every(r => native.some(n => n.min <= r.min && n.max >= r.max)) &&
      native.every(n => entry.ranges.some(r => r.min === n.min) && entry.ranges.some(r => r.max === n.max))
  })
}

// One instance per active video. A failed request stays in automatic mode until
// a new choice or the next entry. Never fight a subsequent native/manual change.
export class QualityController {
  private selection?: Selection
  private preference?: QualityPreference
  private stopped?: QualityStatus
  private switchingSince?: number
  private stalledSince?: number

  release() {
    const selection = this.selection
    this.selection = undefined
    this.switchingSince = this.stalledSince = undefined
    if (!selection) return
    const { playback, engine, id, original, manager, select } = selection
    try {
      const owned = owns(selection)
      if (select && manager?.createFilteredVideoStreamListOverride === select) manager.createFilteredVideoStreamListOverride = undefined
      if (!owned || playback.playbackStreamManager?.createFilteredVideoStreamListOverride) return
      // Netflix also copies every write to a shared default. Don't replace a
      // newer default (e.g. the next episode's) when releasing an older one.
      const filter = engine.videoStreamFilter
      const previous = filter.bitrateFiltersByViewable[id]
      const newerDefault = filter.defaultBitrateFilters
      try {
        if (playback.ase === engine) playback.setVideoBitrateRangesForViewable?.(id)
        if (filter.bitrateFiltersByViewable[id] === previous) engine.setVideoBitrateRanges(original, id)
      } catch {
        if (filter.bitrateFiltersByViewable[id] === previous) engine.setVideoBitrateRanges(original, id)
      } finally {
        if (newerDefault !== previous && filter.defaultBitrateFilters === filter.bitrateFiltersByViewable[id]) {
          filter.defaultBitrateFilters = newerDefault
        }
      }
    } catch { /* The session was disposed. */ }
  }

  private stop(status: QualityStatus) {
    this.release()
    this.stopped = status
    return status
  }

  private fallback(reason: string) {
    return this.stop({ mode: 'fallback', message: `${reason}，本集已回到 Netflix 自动。` })
  }

  update(catalog: PlaybackCatalog | undefined, preference: QualityPreference, current: Resolution | undefined,
    video: Pick<HTMLVideoElement, 'paused' | 'readyState'>): QualityStatus {
    if (preference !== this.preference) {
      this.release()
      this.preference = preference
      this.stopped = undefined
    }
    if (this.stopped) return this.stopped
    try {
      if (this.selection && !owns(this.selection)) return this.stop(external)
      // The internal segment can advance before the URL and DOM. In that
      // interval the previous title no longer has a matching catalog.
      const active = this.selection
      if (active && (active.playback.currentSegment?.movieId !== active.id || active.playback.ase !== active.engine ||
        (catalog && (catalog.playback !== active.playback || catalog.id !== active.id)))) {
        this.release()
      }
      const override = catalog?.playback.playbackStreamManager?.createFilteredVideoStreamListOverride
      if (override && override !== this.selection?.select) return this.stop(external)
      if (!this.selection) {
        if (!catalog) return unavailable
        const { playback, id, streams, sizes } = catalog
        const engine = playback.ase
        if (!engine?.videoStreamFilter?.bitrateFiltersByViewable || !engine.setVideoBitrateRanges ||
          !playback.setVideoBitrateRangesForViewable || !playback.createVideoBitrateRanges || !playback.restartStreaming) return unavailable
        if (preference === 'auto') return automatic
        const target = chooseResolution(sizes, preference)
        if (!target) return this.fallback('本集没有符合偏好的画质')
        const original = playback.createVideoBitrateRanges(id)
        const active = engine.videoStreamFilter.bitrateFiltersByViewable[id]
        if (!active || !Array.isArray(original)) return unavailable
        if (!sameRanges(active, original)) return this.stop(external)
        const ranges = rangesForSize(streams, original, target)
        if (!ranges) return unavailable
        if (playback.currentSegment?.movieId !== id) return unavailable
        this.selection = { playback, engine, id, original, ranges, target }
        attachSelector(this.selection)
        engine.setVideoBitrateRanges(ranges, id)
        if (!owns(this.selection)) return this.stop(unavailable)
        // A natural startup can honor the filter before any frame is decoded.
        if (current && current.key !== target.key && video.readyState >= 2) playback.restartStreaming()
      }
      const target = this.selection.target
      const reached = current?.key === target.key
      const now = Date.now()
      if (video.paused || video.readyState >= 3) this.stalledSince = undefined
      else this.stalledSince ??= now
      if (reached || video.paused) this.switchingSince = undefined
      else this.switchingSince ??= now
      if (this.stalledSince !== undefined && now - this.stalledSince >= 12_000) return this.fallback('缓冲时间过长')
      if (this.switchingSince !== undefined && now - this.switchingSince >= 20_000) return this.fallback('切换超时')
      const substituted = preference !== 'highest' && preference !== target.key
      return {
        mode: reached ? 'selected' : 'switching', target,
        message: (substituted ? '本集缺少指定档位，' : '') + (reached
          ? `当前已达到 ${target.label}。` : `正在切换至 ${target.label}${video.paused ? '，继续播放后确认' : ''}…`),
      }
    } catch { return this.fallback('画质切换失败') }
  }
}
