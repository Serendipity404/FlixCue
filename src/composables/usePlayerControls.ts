import { shallowRef, watch, type Ref } from 'vue'
import { findControlAnchor } from '@/services/netflix/playerDom'
import buttonCss from '@/styles/player-button.css?inline'

// Netflix unmounts the entire controls row after inactivity, independently of the video.
export function usePlayerControls(container: Readonly<Ref<HTMLElement | null>>) {
  const target = shallowRef<ShadowRoot | HTMLElement>()
  watch(container, (player, _, cleanup) => {
    if (!player) return
    const host = document.createElement('div')
    host.dataset.nbsControl = ''
    let root: ShadowRoot | HTMLElement = host
    try { root = host.attachShadow({ mode: 'open' }) } catch { /* Prefixed styles also work without Shadow DOM. */ }
    const style = document.createElement('style')
    style.textContent = buttonCss
    root.appendChild(style)
    let reference: HTMLElement | undefined
    let frame = 0
    function resize() {
      if (!reference) return
      const width = reference.offsetWidth || 32
      const height = reference.offsetHeight || width
      const gap = Math.min(30, Math.round(width * 0.65))
      // Let the row grow for an optional quality badge without stretching the subtitle icon.
      host.style.cssText = `display:flex;position:relative;align-items:center;flex:0 0 auto;width:max-content;height:${height}px;--nbs-icon-width:${width}px;gap:${Math.min(18, gap)}px;margin-inline-end:${gap}px`
    }
    const sizeObserver = new ResizeObserver(resize)
    function sync() {
      frame = 0
      const anchor = findControlAnchor(player!)
      if (!anchor) {
        host.remove()
        sizeObserver.disconnect()
        reference = undefined
        return
      }
      if (reference !== anchor.button) {
        sizeObserver.disconnect()
        reference = anchor.button
        sizeObserver.observe(reference)
        resize()
      }
      if (host.nextElementSibling !== anchor.anchor) anchor.row.insertBefore(host, anchor.anchor)
    }
    const observer = new MutationObserver(() => {
      if (!frame && (!host.isConnected || !reference?.isConnected || !host.nextElementSibling?.contains(reference))) {
        frame = requestAnimationFrame(sync)
      }
    })
    observer.observe(player, { childList: true, subtree: true })
    target.value = root
    sync()
    cleanup(() => {
      observer.disconnect()
      sizeObserver.disconnect()
      cancelAnimationFrame(frame)
      target.value = undefined
      host.remove()
    })
  }, { immediate: true })
  return target
}
