<script setup lang="ts">
import { computed, nextTick, ref, watch, type CSSProperties } from 'vue'
import type { AppearanceSettings, PlaybackSettings, PlayerSnapshot, QualityPreference } from '@/models/settings'
import type { PlaybackInfo } from '@/composables/usePlayback'
import { usePlayerBounds } from '@/composables/usePlayerBounds'
import { qualityLabel } from '@/services/netflix/resolution'
import PanelIcon from './PanelIcon.vue'

const props = defineProps<{
  target?: ShadowRoot | HTMLElement
  preferences: PlaybackSettings
  appearance: AppearanceSettings
  info: PlaybackInfo
  player: PlayerSnapshot
  panelOpen: boolean
}>()
const { current, sizes, quality, canChoose } = props.info
const corner = computed(() => props.preferences.qualityPosition === 'corner')
const bounds = usePlayerBounds(() => corner.value ? props.player.fullscreenContainer ?? props.player.container : null)
const cornerStyle = computed(() => ({
  left: `${bounds.value.left + Math.min(30, bounds.value.width * .04)}px`,
  top: `${bounds.value.top + Math.min(90, bounds.value.height * .24)}px`,
}))
const open = ref(false)
const trigger = ref<HTMLButtonElement>()
const menu = ref<HTMLElement>()
const placement = ref<CSSProperties>({})
const choices = computed(() => [
  { key: 'highest' as const, label: qualityLabel('highest') },
  { key: 'auto' as const, label: qualityLabel('auto') },
  ...sizes.value,
])
const missing = computed(() => !choices.value.some(item => item.key === props.preferences.quality))
const description = computed(() => current.value ? qualityLabel(current.value.key) : '检测中')

function close() {
  open.value = false
  if (trigger.value?.isConnected) trigger.value.focus({ preventScroll: true })
}
function show() {
  if (!trigger.value || props.panelOpen) return
  if (open.value) return close()
  const rect = trigger.value.getBoundingClientRect()
  const width = Math.min(innerWidth - 24, 294)
  const left = corner.value ? rect.left : rect.right - width
  const above = rect.top > innerHeight - rect.bottom
  placement.value = {
    width: `${width}px`, left: `${Math.max(12, Math.min(left, innerWidth - width - 12))}px`,
    maxHeight: `${Math.max(100, (above ? rect.top : innerHeight - rect.bottom) - 24)}px`,
    ...(above ? { bottom: `${innerHeight - rect.top + 12}px` } : { top: `${rect.bottom + 12}px` }),
  }
  open.value = true
  nextTick(() => {
    const selected = menu.value?.querySelector<HTMLButtonElement>('button[aria-checked="true"]:enabled')
    const first = selected ?? menu.value?.querySelector<HTMLButtonElement>('button:enabled')
    first?.focus()
  })
}
function choose(key: QualityPreference) {
  props.preferences.quality = key
  close()
}
function navigate(event: KeyboardEvent) {
  if (!menu.value) return
  if (event.key === 'Escape' || event.key === 'Tab') {
    event.preventDefault()
    return close()
  }
  const items = [...menu.value.querySelectorAll<HTMLButtonElement>('button:enabled')]
  const index = items.indexOf(event.target as HTMLButtonElement)
  let next: number
  switch (event.key) {
    case 'ArrowUp': next = index - 1; break
    case 'ArrowDown': next = index + 1; break
    case 'Home': next = 0; break
    case 'End': next = items.length - 1; break
    default: return
  }
  event.preventDefault()
  items[(next + items.length) % items.length]?.focus()
}
watch([() => props.panelOpen, corner, () => props.player.video, () => props.target], () => { open.value = false })
watch(open, (value, _, cleanup) => {
  if (!value) return
  window.addEventListener('resize', close)
  document.addEventListener('fullscreenchange', close)
  cleanup(() => {
    window.removeEventListener('resize', close)
    document.removeEventListener('fullscreenchange', close)
  })
})
</script>

<template>
  <Teleport v-if="corner ? bounds.width > 0 && player.video : target" :to="target ?? 'body'" :disabled="corner">
    <button ref="trigger" type="button" :class="corner ? 'nbs-quality-corner' : 'nbs-quality-button'"
      :style="corner ? cornerStyle : undefined" aria-haspopup="menu" :aria-expanded="open" :aria-label="`画质，当前${description}`"
      :title="`播放画质 · ${description}`" @click.stop="show" @pointerdown.stop @mousedown.stop @dblclick.stop
      @keydown.stop @keyup.stop @keydown.down.prevent="show">
      <span>{{ current?.label ?? '检测中' }}</span>
    </button>
  </Teleport>
  <div v-if="open" class="nbs-quality-dismiss" @click.self.stop="close" @pointerdown.stop @pointerup.stop @mousedown.stop
    @mouseup.stop @dblclick.stop @keydown.stop="navigate" @keyup.stop @wheel.stop>
    <div ref="menu" class="nbs-quality-menu" :style="placement" :data-theme="appearance.theme" :data-mode="appearance.mode"
      role="menu" aria-label="选择播放画质" @click.stop>
      <header>播放画质<strong>{{ description }}</strong></header>
      <div class="nbs-quality-items">
        <button v-for="item in choices" :key="item.key" type="button" role="menuitemradio" tabindex="-1"
          :aria-checked="preferences.quality === item.key" :disabled="item.key !== 'auto' && !canChoose" @click="choose(item.key)">
          <span>{{ item.label }}</span>
          <small v-if="'width' in item">{{ item.width }} × {{ item.height }}</small>
          <PanelIcon v-if="preferences.quality === item.key" name="check" />
        </button>
      </div>
      <footer role="status">{{ missing ? `偏好 ${qualityLabel(preferences.quality)}。` : '' }}{{ quality.message }}</footer>
    </div>
  </div>
</template>
