import type { NetflixSubtitlePayload, TranslationSettings } from '@/models/settings'
import type { SubtitleTrack, SubtitleTrackDescriptor } from '@/models/subtitle'
import { parseSubtitlePayload, parseSubtitleContent } from './SubtitleParser'
import { TranslationCache } from '@/services/translation/TranslationCache'
import { translateTrack, type TranslationProvider } from '@/services/translation/TranslationProvider'

export type SourceSlot = 'original' | 'translation'

export class SubtitleSourceManager {
  private tracks = new Map<string, SubtitleTrack>()

  get allTracks(): SubtitleTrack[] {
    return [...this.tracks.values()]
  }

  getTrack(id: string): SubtitleTrack | undefined {
    return this.tracks.get(id)
  }

  addTrack(track: SubtitleTrack): SubtitleTrack {
    this.tracks.set(track.id, track)
    return track
  }

  removeTrack(id: string): void {
    this.tracks.delete(id)
  }

  clear(): void {
    this.tracks.clear()
  }

  ingestNetflixPayload(payload: NetflixSubtitlePayload, preprocessText = true): SubtitleTrack {
    const descriptor: SubtitleTrackDescriptor = {
      ...payload.track,
      source: 'netflix',
    }
    const result = parseSubtitlePayload(payload.raw, descriptor, {
      formatHint: payload.formatHint || descriptor.format,
      preprocessText,
    })
    const track = {
      ...result.track,
      metadata: {
        ...result.track.metadata,
        episodeKey: payload.episodeKey,
      },
    }
    return this.addTrack(track)
  }

  async importLocalFile(file: File, slot: SourceSlot, language: string, preprocessText = true, signal?: AbortSignal): Promise<SubtitleTrack> {
    if (file.size > 5 * 1024 * 1024) throw new Error('Subtitle file exceeds 5 MiB')
    const content = await file.text()
    signal?.throwIfAborted()
    const id = `local:${slot}`
    const descriptor: SubtitleTrackDescriptor = {
      id,
      label: file.name,
      language: language || 'und',
      source: 'local',
      format: 'unknown',
    }
    const result = parseSubtitleContent(content, descriptor, {
      fileName: file.name,
      preprocessText,
    })
    return this.addTrack({
      ...result.track,
      metadata: {
        ...result.track.metadata,
        slot,
      },
    })
  }

  async createTranslation(
    sourceTrack: SubtitleTrack,
    settings: TranslationSettings,
    cache: TranslationCache,
    provider?: TranslationProvider,
    signal?: AbortSignal,
  ): Promise<SubtitleTrack> {
    const track = await translateTrack(sourceTrack, settings, cache, provider, signal)
    signal?.throwIfAborted()
    return this.addTrack(track)
  }
}
