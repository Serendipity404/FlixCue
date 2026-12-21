<script setup lang="ts">
import type { LayoutSettings } from '@/models/settings'
defineProps<{ layout: LayoutSettings }>()
function rangeProgress(value: number, min = 0, max = 1) {
  return { '--progress': `${(value - min) * 100 / (max - min)}%` }
}
</script>
<template>
  <div class="nbs-form-grid">
    <label>字幕排列
      <select v-model="layout.order">
        <option value="original-first">原文在上，译文在下</option>
        <option value="translation-first">译文在上，原文在下</option>
      </select>
    </label>
    <label>字幕位置
      <select v-model="layout.position">
        <option value="top">靠上</option><option value="center">居中</option>
        <option value="bottom">靠下</option><option value="custom">自定义</option>
      </select>
    </label>
    <label v-if="layout.position === 'custom'" class="nbs-range nbs-wide">自定义位置 <output>{{ layout.positionPercent }}%</output>
      <input v-model.number="layout.positionPercent" :style="rangeProgress(layout.positionPercent, 5, 95)" aria-label="自定义位置" type="range" min="5" max="95" />
    </label>
    <label class="nbs-range">字号 <output>{{ layout.fontSizePx }} px</output>
      <input v-model.number="layout.fontSizePx" :style="rangeProgress(layout.fontSizePx, 10, 96)" aria-label="字号" type="range" min="10" max="96" />
    </label>
    <label class="nbs-range">最大宽度 <output>{{ layout.maxWidthPercent }}%</output>
      <input v-model.number="layout.maxWidthPercent" :style="rangeProgress(layout.maxWidthPercent, 30, 100)" aria-label="最大宽度" type="range" min="30" max="100" />
    </label>
    <label class="nbs-range">字幕不透明度 <output>{{ Math.round(layout.opacity * 100) }}%</output>
      <input v-model.number="layout.opacity" :style="rangeProgress(layout.opacity, .1)" aria-label="字幕不透明度" type="range" min="0.1" max="1" step="0.05" />
    </label>
    <label class="nbs-range">背景不透明度 <output>{{ Math.round(layout.backgroundOpacity * 100) }}%</output>
      <input v-model.number="layout.backgroundOpacity" :style="rangeProgress(layout.backgroundOpacity)" aria-label="背景不透明度" type="range" min="0" max="1" step="0.05" />
    </label>
    <label class="nbs-color">原文颜色 <span>{{ layout.originalColor }}</span><input v-model="layout.originalColor" aria-label="原文颜色" type="color" /></label>
    <label class="nbs-color">译文颜色 <span>{{ layout.translationColor }}</span><input v-model="layout.translationColor" aria-label="译文颜色" type="color" /></label>
    <label>字体粗细
      <select v-model.number="layout.fontWeight">
        <option :value="400">正常</option><option :value="500">中等</option>
        <option :value="600">半粗</option><option :value="700">粗体</option>
      </select>
    </label>
    <label class="nbs-switch"><span>高亮当前句</span><input v-model="layout.highlightCurrent" type="checkbox" role="switch" /></label>
  </div>
</template>
