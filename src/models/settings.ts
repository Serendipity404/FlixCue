import type { SubtitleSourceSelection, SubtitleTrackDescriptor } from './subtitle'

export const SETTINGS_VERSION = 1

export type LayoutOrder = 'original-first' | 'translation-first'
export type VerticalPosition = 'top' | 'center' | 'bottom' | 'custom'

export const THEMES = ['red', 'blue', 'green', 'purple', 'orange'] as const
export const COLOR_MODES = ['dark', 'light', 'system'] as const
export interface AppearanceSettings {
  theme: typeof THEMES[number]
  mode: typeof COLOR_MODES[number]
}

export interface LayoutSettings {
  order: LayoutOrder
  highlightCurrent: boolean
  fontSizePx: number
  originalColor: string
  translationColor: string
  fontWeight: 400 | 500 | 600 | 700
  position: VerticalPosition
  positionPercent: number
  maxWidthPercent: number
  opacity: number
  backgroundOpacity: number
  lineHeight: number
}

export const QUALITY_POSITIONS = ['controls', 'corner', 'hidden'] as const
export type ResolutionKey = `${number}x${number}`
export type QualityPreference = 'highest' | 'auto' | ResolutionKey

export interface PlaybackSettings {
  useDefaultVolume: boolean
  volumePercent: number
  quality: QualityPreference
  qualityPosition: typeof QUALITY_POSITIONS[number]
}

export interface TimingSettings {
  originalOffsetMs: number
  translationOffsetMs: number
  mergeGapMs: number
  preprocessText: boolean
}

export interface TranslationSettings {
  providerId: string
  endpoint: string
  apiKey: string
  model: string
  targetLanguage: string
  sourceLanguage: string
  batchSize: number
}

export interface ShortcutSettings {
  togglePanel: string
  toggleSubtitles: string
}

export interface AdvancedSettings {
  debug: boolean
  showCompatibilityWarnings: boolean
}

export interface UserSettings {
  version: number
  enabled: boolean
  original: SubtitleSourceSelection
  translation: SubtitleSourceSelection
  layout: LayoutSettings
  appearance: AppearanceSettings
  playback: PlaybackSettings
  timing: TimingSettings
  translationService: TranslationSettings
  shortcuts: ShortcutSettings
  advanced: AdvancedSettings
}

export interface PersistedSettings {
  version: number
  settings: Partial<UserSettings>
}

export interface PlayerSnapshot {
  video: HTMLVideoElement | null
  container: HTMLElement | null
  fullscreenContainer: Element | null
  url: string
  title: string
  currentTime: number
  paused: boolean
  playbackRate: number
  duration: number
}

export type AdapterStatus = 'idle' | 'waiting' | 'ready' | 'unsupported' | 'error'

export interface NetflixAdapterState {
  status: AdapterStatus
  message: string
  player: PlayerSnapshot
  tracks: SubtitleTrackDescriptor[]
  catalogPending: boolean
  episodeKey: string
}

export interface NetflixSubtitlePayload {
  track: SubtitleTrackDescriptor
  raw: unknown
  formatHint?: string
  episodeKey: string
}

export interface NetflixAdapterEventMap {
  state: NetflixAdapterState
  payload: NetflixSubtitlePayload
  player: PlayerSnapshot
  error: Error
}

export type NetflixAdapterEventName = keyof NetflixAdapterEventMap
