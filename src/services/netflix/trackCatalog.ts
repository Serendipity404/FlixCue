import type { SubtitleTrackDescriptor } from '@/models/subtitle'

export type RawTrack = Record<string, unknown>
export interface TextResource {
  descriptor: SubtitleTrackDescriptor
  key: string
  variant: string
  urls: string[]
}

export interface TextPlayer {
  getMovieId(): string | number
  getTimedTextTrackList?(): RawTrack[]
  getTextTrackList?(): RawTrack[]
  getTimedTextTrack?(): RawTrack | null
  setTimedTextTrack?(track: RawTrack): unknown
}
interface PlayerPage {
  netflix?: { appContext: { state: { playerApp: { getAPI(): { videoPlayer: {
    getAllPlayerSessionIds(): string[]
    getVideoPlayerBySessionId(id: string): TextPlayer
  } } } } } }
}

// Never assume the first session is the feature. Previews and the next episode can coexist.
export function findTextPlayer(page: Window | undefined, episodeKey: string) {
  if (!page || !episodeKey) return
  try {
    const api = (page as PlayerPage).netflix?.appContext.state.playerApp.getAPI().videoPlayer
    for (const id of api?.getAllPlayerSessionIds() ?? []) {
      try {
        const player = api!.getVideoPlayerBySessionId(id)
        if (String(player.getMovieId()) !== episodeKey) continue
        const tracks = player.getTimedTextTrackList?.() ?? player.getTextTrackList?.()
        if (Array.isArray(tracks) && tracks.length) return { player, tracks: tracks.slice(0, 128) }
      } catch { /* Session was disposed while switching episodes. */ }
    }
  } catch { /* The private API may not exist yet. */ }
}

export function trackKey(item: RawTrack | null | undefined) {
  const key = item?.trackId ?? item?.id ?? item?.new_track_id
  return typeof key === 'string' || typeof key === 'number' ? String(key).slice(0, 256) : ''
}

function languageName(code: string) {
  try { return new Intl.DisplayNames(['zh-CN'], { type: 'language' }).of(code) ?? code }
  catch { return code }
}

export function describeTrack(item: RawTrack, urls: string[] = []): TextResource | undefined {
  const language = item.bcp47 ?? item.language
  if (item.isNoneTrack || typeof language !== 'string' || !/^[\w-]{1,40}$/.test(language)) return
  const forced = !!item.isForcedNarrative
  const cc = item.trackType === 'ASSISTIVE' || item.rawTrackType === 'CLOSEDCAPTIONS'
  const type = forced ? 'forced' : cc ? 'cc' : 'full'
  const name = item.displayName ?? item.languageDescription
  const label = !forced && typeof name === 'string' && name ? name.slice(0, 80) : languageName(language)
  const variant = [item.variant, item.subType].filter(v => typeof v === 'string' && v).join(' · ').slice(0, 64)
  return {
    key: trackKey(item), variant, urls,
    descriptor: {
      id: `netflix:${language}:${type}`, language, source: 'netflix', isForced: forced, format: 'unknown',
      label: label + (forced ? ' · 仅强制字幕' : cc ? ' · CC' : '') + (variant ? ` · ${variant}` : ''),
      availability: item.isImageBased ? 'image' : urls.length ? 'ready' : 'waiting',
    },
  }
}

function sameVersion(a: TextResource, b: TextResource) {
  return a.descriptor.id === b.descriptor.id && a.variant === b.variant
}

// A later response may hydrate only one track. Keep the other tracks and refresh signed URLs in place.
export function mergeResources(stored: TextResource[], incoming: TextResource[]) {
  const result = [...stored]
  for (const next of incoming) {
    const index = result.findIndex(old => old.key && next.key ? old.key === next.key : sameVersion(old, next))
    if (index < 0) result.push(next)
    else if (next.urls.length || !result[index].urls.length) result[index] = { ...next, key: next.key || result[index].key }
  }
  return result.slice(0, 256)
}

export function buildCatalog(resources: TextResource[], tracks: RawTrack[] = []) {
  const native: TextResource[] = []
  for (const item of tracks) {
    if (!item || typeof item !== 'object') continue
    const row = describeTrack(item)
    if (!row || native.some(t => t.key && t.key === row.key)) continue
    native.push(row)
  }
  const rows = native.length ? native.map(row => {
    if (row.descriptor.availability === 'image') return row
    const exact = row.key && resources.find(r => r.key === row.key && r.descriptor.id === row.descriptor.id)
    const matches = resources.filter(r => sameVersion(row, r) && (!r.key || !row.key))
    const match = exact || (matches.length === 1 && native.filter(t => sameVersion(t, row)).length === 1 && matches[0])
    return match && match.urls.length ? { ...row, urls: match.urls,
      descriptor: { ...row.descriptor, availability: 'ready' as const } } : row
  }) : [...resources]
  // The manifest may contain additional forced narratives for other audio languages.
  if (native.length) rows.push(...resources.filter(r => r.descriptor.isForced && r.urls.length &&
    !native.some(t => sameVersion(t, r))))
  const counts = new Map<string, number>()
  return rows.map(row => {
    const { id, label } = row.descriptor
    const n = (counts.get(id) ?? 0) + 1
    counts.set(id, n)
    return n === 1 ? row : { ...row, descriptor: { ...row.descriptor, id: `${id}:${n}`, label: `${label} (${n})` } }
  })
}
