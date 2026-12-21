export type SubtitleSourceKind = 'netflix' | 'translation' | 'local'

export type SubtitleFormat = 'srt' | 'vtt' | 'ttml' | 'dfxp' | 'nflx' | 'unknown'

export interface SubtitleCue {
  id: string
  start: number
  end: number
  text: string
  sourceId?: string
  originalIndex?: number
}

export interface SubtitleTrack {
  id: string
  label: string
  language: string
  source: SubtitleSourceKind
  format: SubtitleFormat
  cues: SubtitleCue[]
  fileName?: string
  isForced?: boolean
  metadata?: Record<string, string | number | boolean>
}

export interface SubtitleSourceSelection {
  kind: SubtitleSourceKind | 'none'
  trackId: string
}

export interface BilingualCue {
  id: string
  original?: SubtitleCue
  translation?: SubtitleCue
  start: number
  end: number
}

export interface SubtitleParseResult {
  track: SubtitleTrack
  warnings: string[]
}

export interface SubtitleFormatError {
  code: 'empty' | 'unknown-format' | 'malformed-cue' | 'invalid-time'
  message: string
  line?: number
}

export interface TranslationRequest {
  sourceLanguage: string
  targetLanguage: string
  cues: SubtitleCue[]
  model?: string
}

export interface TranslationResponse {
  translations: string[]
  providerId: string
  model?: string
}

export type TrackLoadState =
  | { phase: 'preparing' | 'queued' | 'player' | 'parsing' | 'cached' }
  | { phase: 'download', attempt: number }
  | { phase: 'failed', message: string }

export interface SubtitleTrackDescriptor {
  id: string
  label: string
  language: string
  source: SubtitleSourceKind
  format?: SubtitleFormat
  availability?: 'ready' | 'waiting' | 'image'
  isForced?: boolean
}
