import type { NetflixSubtitlePayload } from '@/models/settings'
import { findPlaybackPlayer } from './playback'
import { buildCatalog, describeTrack, findTextPlayer, mergeResources, trackKey, type TextResource } from './trackCatalog'

const MAX_BYTES = 5 * 1024 * 1024
const PROFILES = ['imsc1.1', 'simplesdh', 'dfxp-ls-sdh', 'webvtt-lssdh-ios8', 'webvtt', 'ttml']

interface TextManifest {
  episodeKey: string
  resources: TextResource[]
}

function object(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object'
}

function subtitleUrls(downloadables: Record<string, unknown>): string[] {
  const urls = new Set<string>()
  for (const profile of PROFILES) {
    const resource = downloadables[profile]
    if (!object(resource) || resource.isImage || Number(resource.size) > MAX_BYTES || !object(resource.urls)) continue
    for (const item of Object.values(resource.urls).slice(0, 5)) {
      const url = object(item) ? item.url : item
      if (typeof url !== 'string' || url.length > 8192) continue
      try {
        const parsed = new URL(url)
        if (parsed.protocol === 'https:' && !parsed.username && !parsed.password && !parsed.port &&
          /(^|\.)(nflxvideo\.net|netflix\.com)$/i.test(parsed.hostname)) urls.add(parsed.href)
      } catch { /* Ignore malformed mirrors. */ }
    }
  }
  return [...urls]
}

// Project the player's normal JSON result onto the whitelisted text fields only.
// Download addresses stay in this module. The UI receives language-based IDs.
export function readTextManifest(value: unknown): TextManifest | undefined {
  if (!object(value)) return
  const data = object(value.result) ? value.result : value
  const tracks = data.textTracks ?? data.timedtexttracks
  if (!Array.isArray(tracks)) return
  const episodeKey = String(data.movieId ?? data.viewableId ?? '')
  if (!/^\d{1,16}$/.test(episodeKey)) return
  const resources: TextResource[] = []
  for (const item of tracks.slice(0, 128)) {
    if (!object(item) || item.isNoneTrack || item.isImageBased) continue
    const files = item.downloadables ?? item.ttDownloadables
    const urls = object(files) ? subtitleUrls(files) : []
    if (!urls.length && item.hydrated !== false) continue
    const row = describeTrack(item, urls)
    if (row) resources.push(row)
  }
  return { episodeKey, resources }
}

export class NativeSelectionChanged extends Error {}

export class NetflixPageBridge {
  private page?: Window
  private manifests = new Map<string, TextResource[]>()
  private restore?: () => void
  private listener?: (episodeKey: string) => void
  private preferredHost = ''
  private nativeQueue: Promise<void> = Promise.resolve()

  start(page: Window & typeof globalThis = typeof unsafeWindow === 'undefined' ? window : unsafeWindow): void {
    if (this.restore) return
    this.page = page
    const json = page.JSON
    const parse = json.parse
    const observe = (value: unknown) => {
      const manifest = readTextManifest(value)
      if (!manifest?.resources.length) return
      const { episodeKey, resources } = manifest
      const combined = mergeResources(this.manifests.get(episodeKey) ?? [], resources)
      this.manifests.delete(episodeKey)
      this.manifests.set(episodeKey, combined)
      // Netflix can preload the next title before SPA navigation.
      if (this.manifests.size > 5) this.manifests.delete(this.manifests.keys().next().value!)
      queueMicrotask(() => this.listener?.(episodeKey))
    }
    const wrapped: typeof parse = function (...args) {
      const value = Reflect.apply(parse, json, args)
      try {
        if (value?.result?.textTracks || value?.textTracks || value?.result?.timedtexttracks || value?.timedtexttracks) observe(value)
      } catch { /* A changed subtitle schema must never interrupt the player. */ }
      return value
    }
    json.parse = wrapped
    this.restore = () => { if (json.parse === wrapped) json.parse = parse }
  }

  subscribe(listener: (episodeKey: string) => void): void {
    this.listener = listener
  }

  getPlaybackPlayer(episodeKey: string, video: HTMLVideoElement) {
    return findPlaybackPlayer(this.page, episodeKey, video)
  }

  private catalog(episodeKey: string) {
    return buildCatalog(this.manifests.get(episodeKey) ?? [], findTextPlayer(this.page, episodeKey)?.tracks)
  }

  getTracks(episodeKey: string) {
    return this.catalog(episodeKey).map(item => item.descriptor)
  }

  isTextPlayerReady(episodeKey: string, video: HTMLVideoElement) {
    const player = findTextPlayer(this.page, episodeKey)?.player
    try {
      return !!player && player.isReady?.() !== false && (!player.getElement || !!player.getElement()?.contains(video)) &&
        (!player.getTimedTextTrack || !!player.getTimedTextTrack())
    } catch { return false }
  }

  trackCacheKey(episodeKey: string, id: string) {
    const row = this.catalog(episodeKey).find(t => t.descriptor.id === id)
    if (!row || row.descriptor.availability === 'image') return ''
    // A language can have more than one edition. Never reuse another cut's cues or a signed URL.
    return JSON.stringify([episodeKey, id, row.key, row.variant])
  }

  // Only the selected slots enter this queue. A second switch must wait for native restoration.
  requestTrack(episodeKey: string, id: string, signal: AbortSignal, onStart?: () => void) {
    const job = this.nativeQueue.then(() => {
      signal.throwIfAborted()
      onStart?.()
      return this.hydrate(episodeKey, id, signal)
    })
    this.nativeQueue = job.catch(() => {})
    return job
  }

  private async hydrate(episodeKey: string, id: string, signal: AbortSignal) {
    signal.throwIfAborted()
    const session = findTextPlayer(this.page, episodeKey)
    const row = this.catalog(episodeKey).find(item => item.descriptor.id === id)
    if (row?.urls.length) return
    const target = session?.tracks.find(t => row?.key && trackKey(t) === row.key)
    const player = session?.player
    const previous = player?.getTimedTextTrack?.()
    if (!player?.setTimedTextTrack || player.isReady?.() === false || !target || !previous || !trackKey(previous) ||
      row?.descriptor.availability === 'image') {
      throw new Error('Native track unavailable')
    }
    const samePlayer = () => findTextPlayer(this.page, episodeKey)?.player === player
    const current = () => trackKey(player.getTimedTextTrack?.())
    const original = trackKey(previous)
    const desired = trackKey(target)
    const delay = () => new Promise(resolve => setTimeout(resolve, 125))
    let switched = false
    let rejected = false
    try {
      if (original !== desired) {
        Promise.resolve(player.setTimedTextTrack(target)).catch(() => { rejected = true })
      }
      const deadline = Date.now() + 15_000
      while (Date.now() < deadline && samePlayer() && !rejected) {
        const selected = current()
        if (selected === desired) switched = true
        else if (switched || (selected && selected !== original)) throw new NativeSelectionChanged('Native selection changed')
        signal.throwIfAborted()
        if (this.manifests.get(episodeKey)?.some(t => t.key === desired && t.urls.length) ||
          this.catalog(episodeKey).some(t => t.descriptor.id === id && t.key === desired && t.urls.length)) return
        await delay()
      }
      throw new Error('Native track unavailable')
    } finally {
      // A switch is asynchronous. Do not overwrite a newer user choice or touch a different episode.
      if (original !== desired && samePlayer()) {
        for (let n = 0; n < 6 && !switched && !rejected && current() === original && samePlayer(); n++) await delay()
        if (samePlayer() && current() === desired) {
          Promise.resolve(player.setTimedTextTrack(previous)).catch(() => { rejected = true })
          for (let n = 0; n < 16 && samePlayer() && current() === desired; n++) await delay()
          if (samePlayer() && current() === desired) throw new Error('Could not restore native track')
        }
      }
    }
  }

  async load(episodeKey: string, id: string, signal: AbortSignal, onAttempt?: (attempt: number) => void): Promise<NetflixSubtitlePayload> {
    const resource = this.catalog(episodeKey).find(item => item.descriptor.id === id)
    if (!resource?.urls.length) throw new Error('Missing subtitle track')
    const urls = [...resource.urls].sort((a, b) =>
      Number(new URL(b).host === this.preferredHost) - Number(new URL(a).host === this.preferredHost))
    // A transient CDN failure can affect every mirror during player startup.
    // Retry the best mirror once after the first pass, then leave retry to the UI.
    for (const [index, url] of [...urls, urls[0]].entries()) {
      signal.throwIfAborted()
      onAttempt?.(index + 1)
      if (index === urls.length) {
        await new Promise(resolve => setTimeout(resolve, 800))
        signal.throwIfAborted()
      }
      try {
        const response = await fetch(url, {
          credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
          signal: AbortSignal.any([signal, AbortSignal.timeout(4500)]),
        })
        if (!response.ok || Number(response.headers.get('content-length')) > MAX_BYTES) continue
        const raw = await response.text()
        signal.throwIfAborted()
        if (raw.length > MAX_BYTES || !/^\s*(?:WEBVTT|<\?xml|<(?:\w+:)?tt[\s>])/i.test(raw)) continue
        this.preferredHost = new URL(url).host
        return { episodeKey, track: resource.descriptor, raw }
      } catch { /* Retry other text mirrors and profiles. */ }
    }
    signal.throwIfAborted()
    throw new Error('No readable Netflix subtitle resource')
  }

  stop(): void {
    this.restore?.()
    this.restore = undefined
    this.listener = undefined
    this.page = undefined
    this.manifests.clear()
  }
}
