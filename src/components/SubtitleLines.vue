<script setup lang="ts">
import { computed } from 'vue'
import type { LayoutSettings } from '@/models/settings'

const props = defineProps<{ settings: LayoutSettings, original?: string, translation?: string }>()
const lines = computed(() => {
  const items = [{ type: 'original', text: props.original }, { type: 'translation', text: props.translation }]
    .filter(item => item.text)
  return props.settings.order === 'original-first' ? items : items.reverse()
})
const style = computed(() => {
  const s = props.settings
  const position = s.position === 'custom' ? s.positionPercent : { top: 12, center: 50, bottom: 78 }[s.position]
  return {
    '--nbs-position': `${position}%`, '--nbs-max-width': `${s.maxWidthPercent}%`,
    '--nbs-font-size': `${s.fontSizePx}px`, '--nbs-font-weight': s.fontWeight,
    '--nbs-line-height': s.lineHeight, '--nbs-original-color': s.originalColor,
    '--nbs-translation-color': s.translationColor, '--nbs-background-opacity': s.backgroundOpacity,
    opacity: s.opacity,
  }
})
</script>
<template>
  <div v-if="lines.length" class="nbs-overlay__content" :style="style">
    <div v-for="line in lines" :key="line.type" class="nbs-overlay__line"
      :class="[`nbs-overlay__line--${line.type}`, { 'nbs-overlay__line--highlighted': settings.highlightCurrent }]">
      {{ line.text }}
    </div>
  </div>
</template>
