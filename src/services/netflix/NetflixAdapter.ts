import type {
  NetflixAdapterEventMap, NetflixAdapterEventName, NetflixAdapterState, PlayerSnapshot,
} from '@/models/settings'
import type { SubtitleTrackDescriptor } from '@/models/subtitle'
import {
  findNativeCaptionRoot, getEpisodeKey, getPlayerSnapshot, isNetflixWatchPage, PlayerDetector,
} from './playerDom'
import { NetflixPageBridge } from './pageBridge'

export const DOM_TRACK = 'netflix-dom-fallback'
export const fallback: SubtitleTrackDescriptor = {
  id: DOM_TRACK, label: '跟随 Netflix 当前可见字幕', language: 'und', source: 'netflix', format: 'nflx',
}

type Listener<K extends NetflixAdapterEventName> = (value: NetflixAdapterEventMap[K]) => void

export function defaultNetflixPair(
  tracks: SubtitleTrackDescriptor[], originalId: string, translationId: string, useNetflixOriginal = true,
) {
  // Prefer full subtitles, then CC in the same language. Forced tracks often
  // cover only a few signs or phrases and remain available for manual selection.
  const selectable = tracks.filter(t => t.availability !== 'image')
  const preferred = (id: string) => selectable.find(t => t.id === id) ??
    selectable.find(t => t.id === id.replace(/:\d+$/, ''))
  const full = selectable.filter(t => !t.isForced && t.id !== DOM_TRACK)
    .sort((a, b) => Number(a.id.includes(':cc')) - Number(b.id.includes(':cc')))
  const sameLanguage = (id: string, exclude?: SubtitleTrackDescriptor) => {
    const language = /^netflix:([^:]+):(?:full|cc)(?::\d+)?$/.exec(id)?.[1]
    return full.find(t => t.language === language && t !== exclude)
  }
  const explicitOriginal = useNetflixOriginal ? preferred(originalId) : undefined
  const explicitTranslation = preferred(translationId) ?? sameLanguage(translationId, explicitOriginal)
  const candidates = full.filter(t => t !== explicitTranslation)
  const original = useNetflixOriginal ? explicitOriginal ?? sameLanguage(originalId, explicitTranslation) ??
    candidates.find(t => t.language === 'en') ?? candidates.find(t => t.language.startsWith('en-')) ??
    candidates.find(t => !t.language.startsWith('zh')) ?? candidates[0] ??
    tracks.find(t => t.id === DOM_TRACK && t !== explicitTranslation) : undefined
  const chinese = full.filter(t => t !== original && /^zh(?:-|$)/i.test(t.language))
  const translation = explicitTranslation ?? ['zh-Hans', 'zh-CN', 'zh-Hant', 'zh-TW', 'zh']
    .map(language => chinese.find(t => t.language === language)).find(Boolean) ?? chinese[0]
  return { original: original?.id ?? '', translation: translation?.id ?? '' }
}

export class NetflixAdapter {
  private readonly detector = new PlayerDetector()
  private readonly listeners: { [K in NetflixAdapterEventName]: Set<Listener<K>> } = {
    state: new Set(), payload: new Set(), player: new Set(), error: new Set(),
  }
  private captionObserver?: MutationObserver
  private unsubscribe?: () => void
  private caption = ''
  private temporarySelection?: AbortSignal
  private catalogTimer?: number
  private catalogDeadline = 0
  private state: NetflixAdapterState = {
    status: 'idle', message: '', player: getPlayerSnapshot(), tracks: [], catalogPending: false, episodeKey: '',
  }

  constructor(private readonly bridge = new NetflixPageBridge()) {}

  on<K extends NetflixAdapterEventName>(event: K, listener: Listener<K>): () => void {
    this.listeners[event].add(listener)
    return () => this.listeners[event].delete(listener)
  }

  getState(): NetflixAdapterState { return this.state }

  start(): void {
    this.bridge.subscribe(key => {
      if (key === getEpisodeKey()) this.onPlayerSnapshot(getPlayerSnapshot())
    })
    try { this.bridge.start() } catch { /* The visible-caption fallback still works. */ }
    this.unsubscribe = this.detector.subscribe(snapshot => this.onPlayerSnapshot(snapshot))
    this.detector.start()
  }

  stop(): void {
    window.clearTimeout(this.catalogTimer)
    this.unsubscribe?.()
    this.detector.stop()
    this.bridge.stop()
    this.captionObserver?.disconnect()
    for (const handlers of Object.values(this.listeners)) handlers.clear()
  }

  refreshTracks() {
    this.onPlayerSnapshot(getPlayerSnapshot())
  }

  trackCacheKey(id: string) {
    return this.bridge.trackCacheKey(this.state.episodeKey, id)
  }

  async requestTrack(id: string, signal: AbortSignal, onStart: () => void) {
    const episodeKey = this.state.episodeKey
    try {
      await this.bridge.requestTrack(episodeKey, id, signal, () => {
        this.temporarySelection = signal
        onStart()
      })
    } finally {
      if (this.temporarySelection === signal) {
        this.temporarySelection = undefined
        if (episodeKey === this.state.episodeKey) this.captureCaption()
      }
    }
  }

  loadTrack(id: string, signal: AbortSignal, onAttempt: (attempt: number) => void) {
    return this.bridge.load(this.state.episodeKey, id, signal, onAttempt)
  }

  // The first manifest and video can both arrive before the full native directory.
  // Once ready the player need not emit another DOM change or a second manifest.
  private waitForCatalog(episodeKey: string, video: HTMLVideoElement | null) {
    window.clearTimeout(this.catalogTimer)
    if (!episodeKey) return false
    if (episodeKey !== this.state.episodeKey || video !== this.state.player.video) {
      this.catalogDeadline = Date.now() + 15_000
    }
    const pending = () => Date.now() < this.catalogDeadline && (!video || !this.bridge.isTextPlayerReady(episodeKey, video))
    if (!pending()) return false
    const check = () => {
      if (pending()) this.catalogTimer = window.setTimeout(check, 250)
      else this.refreshTracks()
    }
    this.catalogTimer = window.setTimeout(check, 250)
    return true
  }

  private onPlayerSnapshot(player: PlayerSnapshot): void {
    const episodeKey = isNetflixWatchPage(player.url) ? getEpisodeKey(player.url) : ''
    const changed = episodeKey !== this.state.episodeKey || player.container !== this.state.player.container ||
      player.video !== this.state.player.video
    if (changed) {
      if (episodeKey !== this.state.episodeKey) this.temporarySelection = undefined
      this.captionObserver?.disconnect()
      this.captionObserver = undefined
      this.caption = ''
    }
    const tracks = this.bridge.getTracks(episodeKey).sort((a, b) => Number(!!a.isForced) - Number(!!b.isForced))
    if (episodeKey && (this.caption || this.state.episodeKey === episodeKey && this.state.tracks.some(t => t.id === DOM_TRACK))) {
      tracks.push(fallback)
    }
    this.state = {
      player, episodeKey, tracks, catalogPending: this.waitForCatalog(episodeKey, player.video), message: '',
      status: !episodeKey ? 'unsupported' : player.video ? 'ready' : 'waiting',
    }
    this.emit('state', this.state)
    this.emit('player', player)
    if (episodeKey && player.container && !this.captionObserver) {
      this.captionObserver = new MutationObserver(() => this.captureCaption())
      this.captionObserver.observe(player.container, { childList: true, subtree: true, characterData: true })
      this.captureCaption()
    }
  }

  private captureCaption(): void {
    // A native switch for the other slot is not a new line of the live track.
    if (this.temporarySelection) return
    const { player, episodeKey, tracks } = this.state
    const root = findNativeCaptionRoot(player.container)
    const lines = root?.querySelectorAll<HTMLElement>('.player-timedtext-text-container')
    const text = (lines?.length ? Array.from(lines, line => line.innerText ?? line.textContent).join('\n') : root?.innerText ?? root?.textContent ?? '').trim()
    if (text === this.caption || !player.video || text.length > 2000) return
    this.caption = text
    if (!tracks.some(t => t.id === DOM_TRACK)) {
      this.state = { ...this.state, tracks: [...tracks, fallback] }
      this.emit('state', this.state)
    }
    // Only the currently rendered line is known. Remove it when Netflix clears it.
    const start = player.video.currentTime
    this.emit('payload', {
      track: fallback, episodeKey, formatHint: 'dom-cues',
      raw: text ? { cues: [{ start, end: start + 30, text }] } : null,
    })
  }

  private emit<K extends NetflixAdapterEventName>(event: K, value: NetflixAdapterEventMap[K]): void {
    for (const listener of this.listeners[event]) listener(value)
  }
}
