import { describe, expect, it } from 'vitest'
import {
  findControlAnchor,
  findNativeCaptionRoot,
  findPlayerContainer,
  findVideoElement,
  getEpisodeKey,
  isNetflixWatchPage,
} from '@/services/netflix/playerDom'

describe('Netflix player DOM fixture', () => {
  it('finds the largest video and its data-uia player root', () => {
    document.body.innerHTML = `
      <div data-uia="watch-video">
        <div data-uia="video-canvas"><video></video><div data-uia="subtitle-text">Caption</div></div>
      </div>
    `
    const caption = document.querySelector<HTMLElement>('[data-uia="subtitle-text"]')!
    caption.getBoundingClientRect = () => ({ width: 100, height: 24 } as DOMRect)
    const video = findVideoElement()
    expect(video).toBeInstanceOf(HTMLVideoElement)
    expect(findPlayerContainer(video)?.dataset.uia).toBe('watch-video')
    expect(findNativeCaptionRoot(findPlayerContainer(video))).toBeTruthy()
  })

  it('anchors beside the subtitle control and falls back only inside the button row', () => {
    const root = document.createElement('div')
    root.innerHTML = `<div data-uia="controls-standard">
      <div data-uia="timeline"></div>
      <div class="row"><div><button data-uia="control-audio-subtitle"></button></div>
        <div><button data-uia="control-speed"></button></div>
        <div><button data-uia="control-fullscreen-enter"></button></div></div></div>`
    for (const name of ['control-audio-subtitle', 'control-speed', 'control-fullscreen-enter']) {
      const match = findControlAnchor(root)!
      expect(match.row.className).toBe('row')
      expect(match.button.dataset.uia).toBe(name)
      match.anchor.remove()
    }
    expect(findControlAnchor(root)).toBeUndefined()
  })

  it('extracts watch episode keys and recognizes watch pages', () => {
    expect(getEpisodeKey('https://www.netflix.com/watch/123?trackId=1')).toBe('123')
    expect(isNetflixWatchPage('https://www.netflix.com/watch/123')).toBe(true)
    expect(isNetflixWatchPage('https://www.netflix.com/browse')).toBe(false)
  })
})
