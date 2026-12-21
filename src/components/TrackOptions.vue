<script setup lang="ts">
import { computed } from 'vue'
import type { SubtitleTrackDescriptor } from '@/models/subtitle'
import { DOM_TRACK } from '@/services/netflix/NetflixAdapter'
const props = defineProps<{ tracks: SubtitleTrackDescriptor[] }>()
const groups = computed(() => [
  { name: '普通字幕与 CC', items: props.tracks.filter(t => !t.isForced && t.id !== DOM_TRACK && t.source === 'netflix') },
  { name: '仅强制字幕 · 部分对白或标牌', items: props.tracks.filter(t => t.isForced) },
  { name: '实时字幕', items: props.tracks.filter(t => t.id === DOM_TRACK) },
  { name: '本地文件', items: props.tracks.filter(t => t.source === 'local') },
].filter(g => g.items.length))
</script>
<template>
  <optgroup v-for="group in groups" :key="group.name" :label="group.name">
    <option v-for="track in group.items" :key="track.id" :value="track.id" :disabled="track.availability === 'image'">
      {{ track.label }}{{ track.language !== 'und' ? ` · ${track.language}` : '' }}{{ track.availability === 'image' ? ' · 不支持图片字幕' : track.availability === 'waiting' ? ' · 待播放器提供' : '' }}
    </option>
  </optgroup>
</template>
