import { describe, expect, it } from 'vitest'
import { parseSubtitleContent, parseSubtitlePayload, SubtitleParserError } from '@/services/subtitles/SubtitleParser'
import type { SubtitleTrackDescriptor } from '@/models/subtitle'

const descriptor: SubtitleTrackDescriptor = {
  id: 'fixture',
  label: 'Fixture',
  language: 'en',
  source: 'local',
  format: 'unknown',
}

describe('SubtitleParser', () => {
  it('parses SRT cues and cleans markup and line breaks', () => {
    const result = parseSubtitleContent(
      '1\n00:00:01,000 --> 00:00:03,500\n<strong>Hello</strong> &amp; world\nsecond line\n',
      descriptor,
    )
    expect(result.track.format).toBe('srt')
    expect(result.track.cues).toEqual([
      expect.objectContaining({ start: 1, end: 3.5, text: 'Hello & world second line' }),
    ])
  })

  it('parses WebVTT identifiers and ignores NOTE blocks', () => {
    const result = parseSubtitleContent(
      'WEBVTT\n\nNOTE generated\nignored\n\nintro\n00:00:00.500 --> 00:00:02.000\nWelcome\n',
      descriptor,
      { formatHint: 'vtt', preprocessText: false },
    )
    expect(result.track.cues[0]).toMatchObject({ start: 0.5, end: 2, text: 'Welcome' })
  })

  it('parses TTML and duration-based cues', () => {
    const result = parseSubtitleContent(
      '<?xml version="1.0"?><tt><body><p begin="00:00:02.000" dur="2s">Hello<br/>there</p></body></tt>',
      { ...descriptor, format: 'ttml' },
    )
    expect(result.track.cues[0]).toMatchObject({ start: 2, end: 4, text: 'Hello there' })
  })

  it('converts IMSC ticks and preserves explicit line breaks when requested', () => {
    const { track } = parseSubtitleContent(
      '<tt xmlns:ttp="urn:test" ttp:tickRate="10000000"><body><p begin="171250000t" end="182500000t"><span>A</span><br/>B</p></body></tt>',
      descriptor, { preprocessText: false },
    )
    expect(track.cues[0]).toMatchObject({ start: 17.125, end: 18.25, text: 'A\nB' })
  })

  it('parses bridge cue objects without exposing a text format', () => {
    const result = parseSubtitlePayload(
      { cues: [{ id: 'a', start: 0, end: 1.25, text: 'A cue' }] },
      { ...descriptor, format: 'nflx' },
    )
    expect(result.track.cues).toHaveLength(1)
    expect(result.track.cues[0]).toMatchObject({ id: expect.stringContaining('a'), end: 1.25 })
  })

  it('rejects empty and unknown input with an actionable error code', () => {
    expect(() => parseSubtitleContent('', descriptor)).toThrowError(SubtitleParserError)
    expect(() => parseSubtitleContent('not a subtitle', descriptor)).toThrowError(/not supported/i)
  })
})
