import type { SubtitleTrack } from '@/models/subtitle'

// Keep parsed text only for this document. Bound both many tiny cues and a few very long lines.
export class NetflixTrackCache {
  private readonly entries = new Map<string, { track: SubtitleTrack, cost: number }>()
  private cost = 0

  constructor(private readonly maxTracks = 12, private readonly budget = 3_000_000) {}

  get size() { return this.entries.size }

  get(key: string) {
    const entry = this.entries.get(key)
    if (!entry) return
    this.entries.delete(key)
    this.entries.set(key, entry)
    return entry.track
  }

  set(key: string, track: SubtitleTrack) {
    if (!key || track.source !== 'netflix' || !track.cues.length) return
    // Estimate the extra object storage per cue in UTF-16 code units.
    const cost = track.cues.reduce((n, cue) => n + 64 + cue.id.length + cue.text.length, 0)
    this.remove(key)
    if (this.maxTracks <= 0 || cost > this.budget) return
    this.entries.set(key, { track, cost })
    this.cost += cost
    while (this.entries.size > this.maxTracks || this.cost > this.budget) {
      this.remove(this.entries.keys().next().value!)
    }
  }

  private remove(key: string) {
    this.cost -= this.entries.get(key)?.cost ?? 0
    this.entries.delete(key)
  }

  clear() {
    this.entries.clear()
    this.cost = 0
  }
}
