import type { BilingualCue, SubtitleCue } from '@/models/subtitle'

export function applyCueOffset(cue: SubtitleCue, offsetMs: number): SubtitleCue {
  const offsetSeconds = offsetMs / 1000
  return {
    ...cue,
    start: Math.max(0, cue.start + offsetSeconds),
    end: Math.max(0, cue.end + offsetSeconds),
  }
}

// The merger emits ordered, non-overlapping intervals including translation-only spans.
export function getCurrentBilingualCue(cues: BilingualCue[], currentTime: number): BilingualCue | undefined {
  if (!Number.isFinite(currentTime)) return
  let lo = 0
  let hi = cues.length
  while (lo < hi) {
    const index = (lo + hi) >>> 1
    const cue = cues[index]
    if (currentTime < cue.start) hi = index
    else if (currentTime >= cue.end) lo = index + 1
    else return cue
  }
}
