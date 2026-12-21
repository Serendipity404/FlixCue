import { ref, watch } from 'vue'

// The userscript host moves into the fullscreen element. Keep fixed overlays
// aligned with the actual player, including embedded and minimized views.
export function usePlayerBounds(target: () => Element | null) {
  const bounds = ref({ left: 0, top: 0, width: 0, height: 0 })
  watch(target, (element, _, cleanup) => {
    const measure = () => {
      const rect = element?.isConnected && element.getBoundingClientRect()
      bounds.value = rect ? { left: rect.left, top: rect.top, width: rect.width, height: rect.height }
        : { left: 0, top: 0, width: 0, height: 0 }
    }
    measure()
    if (!element) return
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    window.addEventListener('resize', measure)
    window.addEventListener('scroll', measure, { passive: true })
    document.addEventListener('fullscreenchange', measure)
    cleanup(() => {
      observer.disconnect()
      window.removeEventListener('resize', measure)
      window.removeEventListener('scroll', measure)
      document.removeEventListener('fullscreenchange', measure)
    })
  }, { immediate: true })
  return bounds
}
