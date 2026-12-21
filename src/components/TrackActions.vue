<script setup lang="ts">
import { computed } from 'vue'
import type { SubtitleTrackDescriptor, TrackLoadState } from '@/models/subtitle'
import { DOM_TRACK } from '@/services/netflix/NetflixAdapter'

const props = defineProps<{
  track?: SubtitleTrackDescriptor
  status?: TrackLoadState
  canFollow: boolean
}>()
const emit = defineEmits<{ request: [], follow: [] }>()
const step = computed(() => {
  const status = props.status
  switch (status?.phase) {
    case 'preparing': return { label: '等待播放器就绪…' }
    case 'queued': return { label: '等待加载字幕…' }
    case 'player': return { label: '正在向 Netflix 请求字幕…', value: 1 }
    case 'download': return { label: status.attempt > 1 ? `正在重试下载（第 ${status.attempt} 次）…` : '正在下载字幕…', value: 2 }
    case 'parsing': return { label: '正在解析字幕…', value: 3 }
  }
})
</script>
<template>
  <div v-if="track && (step || status?.phase === 'failed' || track.id === DOM_TRACK)" class="nbs-track-actions">
    <p v-if="track.id === DOM_TRACK">在 Netflix 菜单选择要跟随的字幕。仅支持一条实时轨，无法整集翻译。</p>
    <template v-else-if="step">
      <div role="status">{{ step.label }}</div>
      <progress max="3" :value="step.value" :aria-label="step.label" :aria-valuetext="step.label" />
      <small v-if="status?.phase === 'player'">临时切换原生字幕，加载后自动恢复。</small>
    </template>
    <template v-else-if="status?.phase === 'failed'">
      <p class="nbs-error" role="alert">{{ status.message }}</p>
      <button type="button" class="nbs-panel__secondary-button" @click="$event.isTrusted && emit('request')">重新加载字幕</button>
      <button v-if="canFollow" type="button" class="nbs-panel__secondary-button" @click="emit('follow')">跟随 Netflix 当前可见字幕</button>
    </template>
  </div>
</template>
