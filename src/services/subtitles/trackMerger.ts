import type { BilingualCue, SubtitleCue, SubtitleTrack } from '@/models/subtitle'
import { applyCueOffset } from './timing'

export interface MergeOptions {
  mergeGapMs?: number
  originalOffsetMs?: number
  translationOffsetMs?: number
}

export function mergeOverlappingCues(cues: SubtitleCue[], gapMs = 0): SubtitleCue[] {
  const merged: SubtitleCue[] = []
  for (const cue of [...cues].sort((a, b) => a.start - b.start || a.end - b.end)) {
    const previous = merged.at(-1)
    if (previous && cue.start <= previous.end + gapMs / 1000 && cue.text === previous.text) {
      previous.end = Math.max(previous.end, cue.end)
    } else merged.push({ ...cue })
  }
  return merged
}

function nearestBoundary(times: number[], value: number, tolerance: number): number {
  let lo = 0
  let hi = times.length
  while (lo < hi) {
    const i = (lo + hi) >>> 1
    if (times[i] < value) lo = i + 1
    else hi = i
  }
  const left = times[lo - 1] ?? -Infinity
  const right = times[lo] ?? Infinity
  const nearest = value - left < right - value ? left : right
  return Math.abs(nearest - value) <= tolerance ? nearest : value
}

function combine(active: Set<SubtitleCue>): SubtitleCue | undefined {
  if (!active.size) return
  const [first, ...others] = active
  if (!others.length) return first
  const text = [...new Set([first, ...others].map(cue => cue.text))].join('\n')
  return { ...first, text }
}

// Build disjoint intervals once. An original sentence can span several translations
// and a translation can appear on its own, including before or after an offset.
export function mergeSubtitleTracks(
  original: SubtitleTrack | undefined,
  translation?: SubtitleTrack,
  options: MergeOptions = {},
): BilingualCue[] {
  const tolerance = (options.originalOffsetMs ?? 0) === (options.translationOffsetMs ?? 0)
    ? (options.mergeGapMs ?? 250) / 1000 : 0
  const originals = mergeOverlappingCues(original?.cues ?? [])
  const starts = originals.map(c => c.start)
  const ends = originals.map(c => c.end).sort((a, b) => a - b)
  const active = { original: new Set<SubtitleCue>(), translation: new Set<SubtitleCue>() }
  type Event = { time: number, slot: keyof typeof active, cue: SubtitleCue, add: boolean }
  const events: Event[] = []
  const schedule = (slot: Event['slot'], cue: SubtitleCue) => {
    if (cue.end <= cue.start) return
    events.push({ time: cue.start, slot, cue, add: true }, { time: cue.end, slot, cue, add: false })
  }
  for (const cue of originals) schedule('original', applyCueOffset(cue, options.originalOffsetMs ?? 0))
  for (const cue of mergeOverlappingCues(translation?.cues ?? [])) {
    const start = nearestBoundary(starts, cue.start, tolerance)
    const end = nearestBoundary(ends, cue.end, tolerance)
    const aligned = start < end ? { ...cue, start, end } : cue
    schedule('translation', applyCueOffset(aligned, options.translationOffsetMs ?? 0))
  }
  events.sort((a, b) => a.time - b.time)
  const result: BilingualCue[] = []
  for (const [index, event] of events.entries()) {
    const set = active[event.slot]
    if (event.add) set.add(event.cue)
    else set.delete(event.cue)
    const end = events[index + 1]?.time
    if (!end || end <= event.time || (!active.original.size && !active.translation.size)) continue
    result.push({
      id: `interval-${index}`, start: event.time, end,
      original: combine(active.original), translation: combine(active.translation),
    })
  }
  return result
}
