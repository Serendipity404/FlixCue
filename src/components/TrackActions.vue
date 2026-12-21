<script setup lang="ts">
import type { SubtitleTrackDescriptor } from '@/models/subtitle'
import { DOM_TRACK } from '@/services/netflix/NetflixAdapter'

defineProps<{
  track?: SubtitleTrackDescriptor
  pending: boolean
  failed: boolean
  canFollow: boolean
  enabled: boolean
}>()
const emit = defineEmits<{ request: [], follow: [] }>()
</script>
<template>
  <div v-if="track" class="nbs-track-actions">
    <p v-if="track.id === DOM_TRACK" class="nbs-panel__hint">在 Netflix 菜单选择要跟随的字幕。仅支持一条实时轨，无法整集翻译。</p>
    <p v-else-if="pending" role="status">正在加载字幕…</p>
    <template v-else-if="failed || track.availability === 'waiting'">
      <p v-if="failed" role="alert">{{ track.availability === 'waiting'
        ? '播放器尚未提供整轨文件。请确认视频能正常播放，再重试。'
        : '已取得文件地址，但整轨读取失败。请检查网络后重试。' }}</p>
      <p v-if="track.availability === 'waiting'" class="nbs-panel__hint">加载时会临时切换 Netflix 原生字幕，完成后恢复。</p>
      <button type="button" class="nbs-panel__secondary-button" :disabled="!enabled" @click="$event.isTrusted && emit('request')">
        {{ failed ? '重新加载字幕' : '通过 Netflix 加载' }}
      </button>
      <button v-if="failed && canFollow" type="button" class="nbs-panel__secondary-button" @click="emit('follow')">跟随 Netflix 当前可见字幕</button>
    </template>
  </div>
</template>
