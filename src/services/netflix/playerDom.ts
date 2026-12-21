import type { PlayerSnapshot } from '@/models/settings'

const PLAYER_ROOT_SELECTORS = [
  '[data-uia="watch-video"]',
  '[data-uia="watch-video-player-view-minimized"]',
  '[data-uia="player"]',
  '[data-uia="video-canvas"]',
]

function isVisible(element: Element): boolean {
  const htmlElement = element as HTMLElement
  const rect = htmlElement.getBoundingClientRect()
  const style = window.getComputedStyle(htmlElement)
  return rect.width > 0 && rect.height > 0 && style.display !== 'none' && style.visibility !== 'hidden'
}

export function findVideoElement(root: ParentNode = document): HTMLVideoElement | null {
  const videos = [...root.querySelectorAll('video')]
  if (videos.length === 0) return null

  return videos
    .filter(isVisible)
    .sort((left, right) => {
      const leftRect = left.getBoundingClientRect()
      const rightRect = right.getBoundingClientRect()
      return rightRect.width * rightRect.height - leftRect.width * leftRect.height
    })[0] ?? videos[0]
}

export function findPlayerContainer(video: HTMLVideoElement | null): HTMLElement | null {
  if (!video) return null

  for (const selector of PLAYER_ROOT_SELECTORS) {
    const container = video.closest<HTMLElement>(selector)
    if (container) return container
  }

  return video.parentElement
}

export function findFullscreenContainer(container: HTMLElement | null): Element | null {
  return document.fullscreenElement ?? container
}

export function getEpisodeKey(url = window.location.href): string {
  const watchMatch = new URL(url, window.location.origin).pathname.match(/\/watch\/([^/]+)/)
  if (watchMatch?.[1]) return watchMatch[1]

  return url.split('#')[0]
}

export function getPlayerSnapshot(): PlayerSnapshot {
  const video = findVideoElement()
  const container = findPlayerContainer(video)
  const fullscreenContainer = findFullscreenContainer(container)

  return {
    video,
    container,
    fullscreenContainer,
    url: window.location.href,
    title: document.title,
    currentTime: video?.currentTime ?? 0,
    paused: video?.paused ?? true,
    playbackRate: video?.playbackRate ?? 1,
    duration: video?.duration ?? 0,
  }
}

export function findControlAnchor(container: HTMLElement): { row: HTMLElement, button: HTMLButtonElement, anchor: HTMLElement } | undefined {
  const controls = container.querySelector<HTMLElement>('[data-uia="controls-standard"]')
  if (!controls) return
  for (const selector of ['[data-uia="control-audio-subtitle"]', '[data-uia="control-speed"]', '[data-uia^="control-fullscreen-"]']) {
    const button: HTMLButtonElement | null = controls.querySelector(`button${selector}`)
    const wrapper: HTMLElement | null = button?.parentElement ?? null
    if (!button || !wrapper || wrapper === controls) continue
    // Some versions put buttons in their own wrapper, others use direct flex children.
    const anchor: HTMLElement = wrapper.querySelectorAll('button[data-uia^="control-"]').length > 1 ? button : wrapper
    const row: HTMLElement | null = anchor.parentElement
    if (!row || row === controls || row.querySelector('[data-uia="timeline"]')) continue
    return { row, button, anchor }
  }
}

export function findNativeCaptionRoot(container: HTMLElement | null): HTMLElement | null {
  if (!container) return null

  return container.querySelector<HTMLElement>('.player-timedtext, [data-uia="subtitle-text"], [data-uia="caption-text"]')
}

export function isNetflixWatchPage(url = window.location.href): boolean {
  const { hostname, pathname } = new URL(url, window.location.origin)
  return hostname === 'www.netflix.com' && /^\/watch\/[^/]+/.test(pathname)
}

export function waitForVideo(
  timeoutMs = 15_000,
  root: ParentNode = document,
): Promise<HTMLVideoElement> {
  const existing = findVideoElement(root)
  if (existing) return Promise.resolve(existing)

  return new Promise((resolve, reject) => {
    const observer = new MutationObserver(() => {
      const video = findVideoElement(root)
      if (!video) return
      observer.disconnect()
      window.clearTimeout(timeout)
      resolve(video)
    })
    const timeout = window.setTimeout(() => {
      observer.disconnect()
      reject(new Error('Timed out waiting for the Netflix video element.'))
    }, timeoutMs)

    observer.observe(root instanceof Node ? root : document.documentElement, {
      childList: true,
      subtree: true,
    })
  })
}

export type PlayerChangeListener = (snapshot: PlayerSnapshot) => void

export class PlayerDetector {
  private observer: MutationObserver | null = null
  private timer: number | null = null
  private listeners = new Set<PlayerChangeListener>()
  private lastSnapshot?: PlayerSnapshot
  private readonly onNavigation = () => this.emitIfChanged(true)

  subscribe(listener: PlayerChangeListener): () => void {
    this.listeners.add(listener)
    listener(getPlayerSnapshot())
    return () => this.listeners.delete(listener)
  }

  start(): void {
    if (this.observer) return

    this.observer = new MutationObserver(() => this.emitIfChanged())
    this.observer.observe(document.documentElement, { childList: true, subtree: true })

    window.addEventListener('popstate', this.onNavigation)
    window.addEventListener('hashchange', this.onNavigation)
    document.addEventListener('fullscreenchange', this.onNavigation)

    this.timer = window.setInterval(() => this.emitIfChanged(), 1000)
    this.emitIfChanged(true)
  }

  stop(): void {
    this.observer?.disconnect()
    this.observer = null
    if (this.timer !== null) window.clearInterval(this.timer)
    this.timer = null

    window.removeEventListener('popstate', this.onNavigation)
    window.removeEventListener('hashchange', this.onNavigation)
    document.removeEventListener('fullscreenchange', this.onNavigation)
    this.lastSnapshot = undefined
  }

  private emitIfChanged(force = false): void {
    const snapshot = getPlayerSnapshot()
    const previous = this.lastSnapshot
    if (!force && previous?.url === snapshot.url && previous.video === snapshot.video &&
      previous.container === snapshot.container && previous.fullscreenContainer === snapshot.fullscreenContainer) return
    this.lastSnapshot = snapshot
    for (const listener of this.listeners) listener(snapshot)
  }
}
