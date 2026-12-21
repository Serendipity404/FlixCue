<script setup lang="ts">
import { computed } from 'vue'
import type { PlaybackInfo } from '@/composables/usePlayback'
import type { PlaybackSettings, QualityPreference } from '@/models/settings'
import { qualityLabel } from '@/services/netflix/resolution'
import PanelIcon from './PanelIcon.vue'

const props = defineProps<{ watchPage: boolean, preferences: PlaybackSettings, info: PlaybackInfo }>()
const { current, volume, volumeError, sizes, quality, canChoose } = props.info
const presets: QualityPreference[] = ['3840x2160', '2560x1440', '1920x1080', '1280x720', '854x480', '640x360']
const choices = computed(() => {
  const keys: QualityPreference[] = ['highest', 'auto', ...(props.watchPage ? sizes.value.map(s => s.key) : presets)]
  return keys.map(key => ({ key, label: qualityLabel(key) }))
})
const missing = computed(() => !choices.value.some(item => item.key === props.preferences.quality))
</script>

<template>
  <div class="nbs-playback">
    <div v-if="watchPage" class="nbs-now" aria-label="当前播放信息">
      <div><PanelIcon name="system" /><span>当前画质<strong>{{ current?.label ?? '检测中' }}
        <small v-if="current">{{ current.width }} × {{ current.height }}</small></strong></span></div>
      <div><PanelIcon name="volume" /><span>当前音量<strong>{{ volume ? `${volume.percent}%` : '检测中' }}
        <small v-if="volume?.muted">已静音</small></strong></span></div>
    </div>
    <section class="nbs-card">
      <label class="nbs-switch"><span>启用默认音量</span>
        <input v-model="preferences.useDefaultVolume" type="checkbox" role="switch" /></label>
      <label class="nbs-range" :class="{ 'nbs-inactive': !preferences.useDefaultVolume }">默认音量
        <output>{{ preferences.volumePercent }}%</output>
        <input v-model.number="preferences.volumePercent" :disabled="!preferences.useDefaultVolume"
          aria-label="默认音量" :style="{ '--progress': `${preferences.volumePercent}%` }" type="range" min="0" max="100" />
      </label>
      <small v-if="volumeError" class="nbs-error">未能应用默认音量，请使用播放器调节。</small>
      <small v-else>下次打开影片或切集时生效。保留静音状态，播放中可自由调节。</small>
    </section>
    <section class="nbs-card">
      <div class="nbs-form-grid">
        <label>默认画质
          <select v-model="preferences.quality" aria-label="默认画质">
            <option v-if="missing" disabled :value="preferences.quality">{{ qualityLabel(preferences.quality) }}{{ watchPage ? '（本集无此档）' : '' }}</option>
            <option v-for="item in choices" :key="item.key" :value="item.key"
              :disabled="watchPage && !canChoose && item.key !== 'auto'">{{ item.label }}</option>
          </select>
        </label>
        <label>画质标签位置
          <select v-model="preferences.qualityPosition" aria-label="画质标签位置">
            <option value="controls">随控制栏显示</option>
            <option value="corner">左上角常驻</option>
            <option value="hidden">关闭</option>
          </select>
        </label>
      </div>
      <p v-if="watchPage" role="status" :class="{ 'nbs-error': quality.mode === 'fallback' }">{{ quality.message }}</p>
      <p v-else>播放时会列出片源提供的画质。缺少指定档位时会尝试较低画质。</p>
      <div class="nbs-row"><small>高画质可能增加流量消耗和缓冲时间。</small>
        <a class="nbs-link" href="https://www.netflix.com/settings/playback" target="_blank" rel="noopener noreferrer">Netflix 播放设置 ↗</a>
      </div>
    </section>
  </div>
</template>
