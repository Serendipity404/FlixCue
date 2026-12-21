<script setup lang="ts">
import SubtitleLines from './SubtitleLines.vue'
import { onBeforeUnmount, ref, watch } from 'vue'
import type { BilingualCue } from '@/models/subtitle'
import type { LayoutSettings, PlayerSnapshot } from '@/models/settings'

const props = defineProps<{
  cue?: BilingualCue
  settings: LayoutSettings
  player: PlayerSnapshot
  visible: boolean
}>()

const bounds = ref({ left: 0, top: 0, width: 0, height: 0 })
let resizeObserver: ResizeObserver | null = null

function updateBounds(): void {
  const element = props.player.fullscreenContainer ?? props.player.container
  if (!element || !document.documentElement.contains(element)) {
    bounds.value = { left: 0, top: 0, width: 0, height: 0 }
    return
  }
  const rect = element.getBoundingClientRect()
  bounds.value = { left: rect.left, top: rect.top, width: rect.width, height: rect.height }
}

function observeContainer(): void {
  resizeObserver?.disconnect()
  const element = props.player.fullscreenContainer ?? props.player.container
  if (element) {
    resizeObserver = new ResizeObserver(updateBounds)
    resizeObserver.observe(element)
  }
  updateBounds()
}

watch(
  [() => props.player.container, () => props.player.fullscreenContainer, () => props.visible],
  observeContainer,
  { immediate: true },
)
window.addEventListener('resize', updateBounds)
window.addEventListener('scroll', updateBounds, { passive: true })
document.addEventListener('fullscreenchange', updateBounds)
onBeforeUnmount(() => {
  resizeObserver?.disconnect()
  window.removeEventListener('resize', updateBounds)
  window.removeEventListener('scroll', updateBounds)
  document.removeEventListener('fullscreenchange', updateBounds)
})
</script>

<template>
  <div
    v-if="visible && cue && bounds.width > 0 && bounds.height > 0"
    class="nbs-overlay"
    :style="{ left: `${bounds.left}px`, top: `${bounds.top}px`, width: `${bounds.width}px`, height: `${bounds.height}px` }"
    aria-live="off"
    aria-label="Bilingual subtitles"
  >
    <SubtitleLines :settings="settings" :original="cue.original?.text" :translation="cue.translation?.text" />
  </div>
</template>
