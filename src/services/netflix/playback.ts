import { findSession, type PlayerSession } from './playerSession'
import { availableResolutions, resolution } from './resolution'

export interface VideoStream {
  width: number
  height: number
  bitrate: number
  contentProfile: string
}

export interface ProfileRanges {
  profile: string
  ranges: Array<{ min: number, max: number }>
}

export interface VideoEngine {
  videoStreamFilter: {
    bitrateFiltersByViewable: Record<string, ProfileRanges[] | undefined>
    defaultBitrateFilters?: ProfileRanges[]
  }
  setVideoBitrateRanges(ranges: ProfileRanges[], id: number | string): void
}

export interface StreamManager {
  createFilteredVideoStreamListOverride?: () => VideoStream[] | undefined
  updateASE?(): void
}

export interface NetflixPlayback {
  currentSegment?: { movieId: number | string }
  createFilteredVideoStreamList?(): VideoStream[]
  createFilteredVideoStreamListInternal?(id: number | string): { filteredStreamList: VideoStream[] }
  playbackStreamManager?: StreamManager
  ase?: VideoEngine
  createVideoBitrateRanges?(id: number | string): ProfileRanges[]
  setVideoBitrateRangesForViewable?(id: number | string): void
  restartStreaming?(): void
}

export interface PlaybackPlayer extends PlayerSession {
  getElement?(): Element | null
  isReady?(): boolean
  getVideoSize?(): { width: number, height: number }
  getInternalPlayer?(): { playback?: NetflixPlayback }
  getVolume?(): number
  getMuted?(): boolean
  setVolume?(level: number): void
  setMuted?(muted: boolean): void
}

export function findPlaybackPlayer(page: Window | undefined, episodeKey: string, video: HTMLVideoElement) {
  if (!video.isConnected) return
  return findSession(page, episodeKey, (player: PlaybackPlayer) => {
    if (player.getElement?.()?.contains(video) && player.isReady?.() !== false) return player
  })
}

export function readResolution(video: HTMLVideoElement, player?: PlaybackPlayer) {
  if (video.readyState < 1) return
  const size = resolution(video.videoWidth, video.videoHeight)
  if (size) return size
  try {
    const fallback = player?.getVideoSize?.()
    return resolution(fallback?.width, fallback?.height)
  } catch { return undefined }
}

export function readPlayback(player: PlaybackPlayer, key: string) {
  try {
    if (String(player.getMovieId()) !== key) return
    const playback = player.getInternalPlayer?.()?.playback
    const id = playback?.currentSegment?.movieId
    if (!playback || id == null || String(id) !== key) return
    const list = playback.createFilteredVideoStreamListInternal?.(id)?.filteredStreamList ??
      playback.createFilteredVideoStreamList?.()
    if (!Array.isArray(list) || !list.length || list.length > 512) return
    // Never pass full stream objects (which can contain addresses) to Vue.
    const streams = list.map(({ width, height, bitrate, contentProfile }) => ({ width, height, bitrate, contentProfile }))
    return { playback, id, streams, sizes: availableResolutions(streams) }
  } catch { return undefined }
}

export type PlaybackCatalog = NonNullable<ReturnType<typeof readPlayback>>

export function readVolume(video: HTMLVideoElement, player?: PlaybackPlayer) {
  try {
    const level = player?.getVolume?.()
    const volume = typeof level === 'number' && level >= 0 && level <= 1 ? level : video.volume
    return { percent: Math.round(volume * 100), muted: player?.getMuted?.() ?? video.muted }
  } catch {
    return { percent: Math.round(video.volume * 100), muted: video.muted }
  }
}

export function applyVolume(player: PlaybackPlayer, video: HTMLVideoElement, percent: number) {
  if (!player.setVolume || !Number.isFinite(percent)) return false
  const { muted } = readVolume(video, player)
  try {
    player.setVolume(Math.max(0, Math.min(100, percent)) / 100)
    return true
  } catch { return false }
  finally {
    // Some versions implicitly unmute when changing volume.
    if (muted !== readVolume(video, player).muted) {
      try { player.setMuted?.(muted) } catch { /* Detached player. */ }
    }
  }
}
