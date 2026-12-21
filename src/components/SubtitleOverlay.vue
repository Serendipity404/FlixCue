<script setup lang="ts">
import SubtitleLines from './SubtitleLines.vue'
import { usePlayerBounds } from '@/composables/usePlayerBounds'
import type { BilingualCue } from '@/models/subtitle'
import type { LayoutSettings, PlayerSnapshot } from '@/models/settings'

const props = defineProps<{
  cue?: BilingualCue
  settings: LayoutSettings
  player: PlayerSnapshot
  visible: boolean
}>()

const bounds = usePlayerBounds(() => props.visible ? props.player.fullscreenContainer ?? props.player.container : null)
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
