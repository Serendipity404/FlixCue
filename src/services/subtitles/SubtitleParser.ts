import type {
  SubtitleCue,
  SubtitleFormat,
  SubtitleFormatError,
  SubtitleParseResult,
  SubtitleTrack,
  SubtitleTrackDescriptor,
} from '@/models/subtitle'

export class SubtitleParserError extends Error implements SubtitleFormatError {
  readonly name = 'SubtitleParserError'
  constructor(
    public readonly code: SubtitleFormatError['code'],
    message: string,
    public readonly line?: number,
  ) {
    super(message)
  }
}

export interface SubtitleParserOptions {
  id?: string
  label?: string
  language?: string
  source?: SubtitleTrack['source']
  formatHint?: string
  fileName?: string
  preprocessText?: boolean
}

interface RawCue {
  start: number
  end: number
  text: string
  id?: string
}

function detectFormat(content: string, hint?: string, fileName?: string): SubtitleFormat {
  const candidate = `${hint ?? ''} ${fileName ?? ''}`.toLowerCase()
  if (candidate.includes('vtt') || /^\s*webvtt/i.test(content)) return 'vtt'
  if (candidate.includes('ttml') || candidate.includes('dfxp') || /<(?:\w+:)?tt(?:\s|>)/i.test(content)) return 'ttml'
  if (candidate.includes('nflx') || candidate.includes('json') || /^\s*[\[{]/.test(content)) return 'nflx'
  if (/\d{1,2}:\d{2}:\d{2}[,.]\d{3}\s*-->/.test(content)) return 'srt'
  return 'unknown'
}

function decodeEntities(text: string): string {
  if (!text.includes('&')) return text
  if (typeof document !== 'undefined') {
    const element = document.createElement('textarea')
    element.innerHTML = text
    return element.value
  }

  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
}

export function cleanSubtitleText(text: string, preprocess = true): string {
  const withoutTags = text
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]*>/g, '')
  const decoded = decodeEntities(withoutTags)
  if (!preprocess) return decoded.trim()

  return decoded
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\s*\n\s*/g, ' ')
    .trim()
}

function parseClockTime(value: string, line?: number): number {
  const input = value.trim().replace(',', '.')
  const secondsMatch = input.match(/^(\d+(?:\.\d+)?)s$/i)
  if (secondsMatch) return Number(secondsMatch[1])

  const parts = input.split(':')
  if (parts.length === 2) {
    const minutes = Number(parts[0])
    const seconds = Number(parts[1])
    if (Number.isFinite(minutes) && Number.isFinite(seconds)) return minutes * 60 + seconds
  }
  if (parts.length === 3) {
    const hours = Number(parts[0])
    const minutes = Number(parts[1])
    const seconds = Number(parts[2])
    if (Number.isFinite(hours) && Number.isFinite(minutes) && Number.isFinite(seconds)) {
      return hours * 3600 + minutes * 60 + seconds
    }
  }

  throw new SubtitleParserError('invalid-time', `Invalid subtitle time: ${value}`, line)
}

function parseTimingLine(line: string, lineNumber: number): { start: number; end: number } {
  const match = line.match(/^\s*([^ ]+)\s*-->\s*([^ ]+)(?:\s+.*)?$/)
  if (!match) {
    throw new SubtitleParserError('malformed-cue', `Malformed cue timing: ${line}`, lineNumber)
  }

  const start = parseClockTime(match[1], lineNumber)
  const end = parseClockTime(match[2], lineNumber)
  if (end <= start) {
    throw new SubtitleParserError('invalid-time', 'Subtitle cue end must be after its start.', lineNumber)
  }
  return { start, end }
}

function normaliseCues(rawCues: RawCue[], preprocess: boolean): SubtitleCue[] {
  return rawCues
    .map((cue, index) => ({
      id: cue.id?.trim() || `cue-${index + 1}`,
      start: cue.start,
      end: cue.end,
      text: cleanSubtitleText(cue.text, preprocess),
      originalIndex: index,
    }))
    .filter((cue) => cue.text.length > 0 && Number.isFinite(cue.start) && Number.isFinite(cue.end) && cue.end > cue.start)
    .sort((left, right) => left.start - right.start || left.end - right.end)
    .map((cue, index) => ({ ...cue, id: `${cue.id}-${index}` }))
}

function parseBlockCues(content: string, format: 'srt' | 'vtt', preprocess: boolean): SubtitleCue[] {
  const blocks = content
    .replace(/^\uFEFF/, '')
    .replace(/^WEBVTT[^\n]*(?:\n|$)/i, '')
    .split(/\r?\n\s*\r?\n/)
    .map((block) => block.trim())
    .filter(Boolean)
  const rawCues: RawCue[] = []

  for (const [blockIndex, block] of blocks.entries()) {
    const lines = block.split(/\r?\n/)
    const timingIndex = lines.findIndex((line) => line.includes('-->'))
    if (timingIndex < 0) {
      if (format === 'vtt' && /^(NOTE|STYLE|REGION)\b/i.test(lines[0])) continue
      continue
    }

    const timing = parseTimingLine(lines[timingIndex], blockIndex + 1)
    rawCues.push({
      id: lines.slice(0, timingIndex).join('-') || undefined,
      start: timing.start,
      end: timing.end,
      text: lines.slice(timingIndex + 1).join('\n'),
    })
  }

  return normaliseCues(rawCues, preprocess)
}

function parseXmlCues(content: string, preprocess: boolean): SubtitleCue[] {
  if (typeof DOMParser === 'undefined') {
    throw new SubtitleParserError('unknown-format', 'TTML parsing requires a DOMParser implementation.')
  }
  const document = new DOMParser().parseFromString(content, 'application/xml')
  if (document.querySelector('parsererror')) {
    throw new SubtitleParserError('malformed-cue', 'The TTML/DFXP document is not valid XML.')
  }

  const root = document.documentElement
  const attr = (name: string) => [...root.attributes].find(a => a.localName === name)?.value
  const [numerator, denominator] = (attr('frameRateMultiplier') ?? '1 1').split(/\s+/).map(Number)
  const frameRate = Number(attr('frameRate') ?? 30) * numerator / denominator
  const tickRate = Number(attr('tickRate') ?? (attr('frameRate') ? frameRate * Number(attr('subFrameRate') ?? 1) : 1))
  if (!(frameRate > 0 && tickRate > 0)) throw new SubtitleParserError('invalid-time', 'Invalid TTML timebase.')
  const parseTime = (value: string | null, line: number): number => {
    if (!value) throw new SubtitleParserError('invalid-time', 'TTML cue is missing a time.', line)
    const unit = value.match(/^(\d+(?:\.\d+)?)(t|f|ms|s|m|h)$/)
    if (unit) {
      const scale: Record<string, number> = { t: 1 / tickRate, f: 1 / frameRate, ms: 0.001, s: 1, m: 60, h: 3600 }
      return Number(unit[1]) * scale[unit[2]]
    }
    const clock = value.match(/^(\d+:\d+:\d+):(\d+)$/)
    if (clock) return parseClockTime(clock[1], line) + Number(clock[2]) / frameRate
    return parseClockTime(value, line)
  }

  for (const br of [...root.getElementsByTagNameNS('*', 'br')]) br.replaceWith('\n')
  const rawCues: RawCue[] = []
  for (const [index, element] of [...root.getElementsByTagNameNS('*', 'p')].entries()) {
    const start = parseTime(element.getAttribute('begin'), index + 1)
    let end = element.getAttribute('end') ? parseTime(element.getAttribute('end'), index + 1) : NaN
    const duration = element.getAttribute('dur')
    if (!Number.isFinite(end) && duration) end = start + parseTime(duration, index + 1)
    if (!Number.isFinite(end) || end <= start) {
      throw new SubtitleParserError('invalid-time', 'TTML cue is missing a valid end or duration.', index + 1)
    }
    rawCues.push({
      id: element.getAttribute('xml:id') || element.getAttribute('id') || undefined,
      start,
      end,
      text: element.textContent || '',
    })
  }

  return normaliseCues(rawCues, preprocess)
}

function parseJsonCues(content: string, preprocess: boolean): SubtitleCue[] {
  let parsed: unknown
  try {
    parsed = JSON.parse(content)
  } catch {
    throw new SubtitleParserError('malformed-cue', 'Subtitle JSON could not be parsed.')
  }

  const candidates = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object' && Array.isArray((parsed as { cues?: unknown }).cues)
      ? (parsed as { cues: unknown[] }).cues
      : []
  if (candidates.length === 0) throw new SubtitleParserError('empty', 'Subtitle JSON does not contain a cue list.')

  const rawCues: RawCue[] = []
  for (const [index, value] of candidates.entries()) {
    if (!value || typeof value !== 'object') continue
    const cue = value as Record<string, unknown>
    const start = Number(cue.start ?? cue.startTime ?? cue.begin)
    const end = Number(cue.end ?? cue.endTime)
    const text = String(cue.text ?? cue.value ?? '')
    if (!Number.isFinite(start) || !Number.isFinite(end)) continue
    rawCues.push({ id: String(cue.id ?? index + 1), start, end, text })
  }
  return normaliseCues(rawCues, preprocess)
}

export function parseSubtitleContent(
  content: string,
  descriptor: SubtitleTrackDescriptor,
  options: SubtitleParserOptions = {},
): SubtitleParseResult {
  if (!content.trim()) throw new SubtitleParserError('empty', 'Subtitle content is empty.')

  const format = detectFormat(content, options.formatHint || descriptor.format, options.fileName)
  if (format === 'unknown') {
    throw new SubtitleParserError('unknown-format', 'The subtitle format is not supported or could not be detected.')
  }
  const preprocess = options.preprocessText ?? true
  const cues = format === 'srt' || format === 'vtt'
    ? parseBlockCues(content, format, preprocess)
    : format === 'ttml' || format === 'dfxp'
      ? parseXmlCues(content, preprocess)
      : parseJsonCues(content, preprocess)
  if (cues.length === 0) throw new SubtitleParserError('empty', 'No usable subtitle cues were found.')

  return {
    track: {
      ...descriptor,
      format,
      cues: cues.map((cue) => ({ ...cue, sourceId: descriptor.id })),
      label: options.label || descriptor.label,
      language: options.language || descriptor.language,
      source: options.source || descriptor.source,
      fileName: options.fileName,
    },
    warnings: [],
  }
}

export function parseSubtitlePayload(
  raw: unknown,
  descriptor: SubtitleTrackDescriptor,
  options: SubtitleParserOptions = {},
): SubtitleParseResult {
  const content = typeof raw === 'string' ? raw : JSON.stringify(raw ?? '')
  return parseSubtitleContent(content, descriptor, options)
}
