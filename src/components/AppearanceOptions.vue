<script setup lang="ts">
import { COLOR_MODES, THEMES, type AppearanceSettings } from '@/models/settings'
import PanelIcon from './PanelIcon.vue'

defineProps<{ appearance: AppearanceSettings }>()
const themeLabels = { red: '经典红', blue: '海洋蓝', green: '翡翠绿', purple: '暮光紫', orange: '琥珀橙' }
const modeLabels = { dark: '深色', light: '浅色', system: '跟随系统' }
</script>

<template>
  <section class="nbs-appearance">
    <h3>显示模式</h3>
    <div class="nbs-modes" role="group" aria-label="显示模式">
      <button v-for="mode in COLOR_MODES" :key="mode" type="button" :aria-pressed="appearance.mode === mode"
        @click="appearance.mode = mode"><PanelIcon :name="mode" />{{ modeLabels[mode] }}</button>
    </div>
    <h3>主题色</h3>
    <div class="nbs-themes" role="group" aria-label="主题色">
      <button v-for="theme in THEMES" :key="theme" type="button" :data-theme="theme" :aria-pressed="appearance.theme === theme"
        @click="appearance.theme = theme">
        <span class="nbs-swatch" aria-hidden="true"><i /><i /><i /><i /></span>
        <span class="nbs-swatch-name">{{ themeLabels[theme] }}<PanelIcon v-if="appearance.theme === theme" name="check" /></span>
      </button>
    </div>
    <p>主题会应用到设置窗口和画质菜单。原文和译文的颜色可在「样式」中单独调整。</p>
  </section>
</template>
