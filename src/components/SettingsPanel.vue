<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { SubtitleTrackDescriptor, TrackLoadState } from '@/models/subtitle'
import type { UserSettings } from '@/models/settings'
import type { SourceSlot } from '@/services/subtitles/SubtitleSourceManager'
import { DOM_TRACK } from '@/services/netflix/NetflixAdapter'
import type { PlaybackInfo } from '@/composables/usePlayback'
import PlaybackOptions from './PlaybackOptions.vue'
import PanelIcon from './PanelIcon.vue'
import AppearanceOptions from './AppearanceOptions.vue'
import SubtitlePreview from './SubtitlePreview.vue'
import SubtitleStyle from './SubtitleStyle.vue'
import TrackOptions from './TrackOptions.vue'
import TrackActions from './TrackActions.vue'

const props = defineProps<{
  watchPage: boolean
  settings: UserSettings
  playback: PlaybackInfo
  tracks: SubtitleTrackDescriptor[]
  cacheSize: number
  saving: boolean
  storageError: boolean
  translating: boolean
  summary: string[]
  subtitleCacheSize: number
  progress: ReadonlyMap<string, TrackLoadState>
  autoPair: Record<SourceSlot, string>
}>()
const emit = defineEmits<{
  close: []
  importFile: [slot: SourceSlot, file: File]
  generateTranslation: []
  clearCache: []
  clearSubtitles: []
  reset: []
  requestTrack: [slot: SourceSlot]
  follow: [slot: SourceSlot]
}>()
const sections = [
  { id: 'subtitles', label: '字幕', title: '字幕来源' },
  { id: 'style', label: '样式', title: '字幕样式' },
  { id: 'timing', label: '同步', title: '同步与文本' },
  { id: 'translation', label: '翻译', title: '翻译服务' },
  { id: 'playback', label: '播放', title: '播放设置' },
  { id: 'appearance', label: '外观', title: '界面外观' },
  { id: 'advanced', label: '高级', title: '高级设置' },
] as const
const active = ref<(typeof sections)[number]['id']>(props.watchPage ? 'subtitles' : 'style')
const panel = ref<HTMLElement>()
const body = ref<HTMLElement>()
const slots = ['original', 'translation'] as const
const names = { original: '原文', translation: '译文' }
const tracksBySlot = computed(() => {
  function list(slot: SourceSlot) {
    const other = slot === 'original' ? 'translation' : 'original'
    return props.tracks.filter(t => t.source === props.settings[slot].kind &&
      !(t.id === DOM_TRACK && props.autoPair[other] === DOM_TRACK))
  }
  return { original: list('original'), translation: list('translation') }
})
function trackValue(slot: SourceSlot) {
  const id = props.settings[slot].trackId
  if (tracksBySlot.value[slot].some(t => t.id === id && t.availability !== 'image')) return id
  return id && props.autoPair[slot] === id.replace(/:\d+$/, '') ? props.autoPair[slot] : ''
}
function autoLabel(slot: SourceSlot) {
  const track = props.tracks.find(t => t.id === props.autoPair[slot])
  if (!track) return '自动匹配'
  return `${props.settings[slot].trackId ? '本集自动' : '自动'} · ${track.label}`
}
function changeKind(slot: SourceSlot) {
  const source = props.settings[slot]
  source.trackId = source.kind === 'local' ? `local:${slot}` : ''
}
function setKey(event: MouseEvent) {
  if (!event.isTrusted) return
  const key = window.prompt('请输入翻译服务密钥。输入时可见，留空确认可删除已保存的密钥。')
  if (key !== null) props.settings.translationService.apiKey = key.trim()
}
function onFileChange(event: Event, slot: SourceSlot) {
  const input = event.target as HTMLInputElement
  if (input.files?.[0]) emit('importFile', slot, input.files[0])
  input.value = ''
}
function handleWheel(event: WheelEvent) {
  if (!body.value?.contains(event.target as Node) && !(event.target as Element).closest('nav')) event.preventDefault()
}
function trapTab(event: KeyboardEvent) {
  if (event.key !== 'Tab' || !panel.value) return
  const elements = Array.from(panel.value.querySelectorAll<HTMLElement>('button:enabled, input:enabled, select:enabled, a[href]'))
    .filter(el => el.getClientRects().length && el.tabIndex >= 0)
  const start = elements[0]
  const end = elements.at(-1)
  if (event.target === (event.shiftKey ? start : end) || event.target === panel.value) {
    event.preventDefault()
    const next = event.shiftKey ? end : start
    next?.focus()
  }
}
let previous: HTMLElement | null
onMounted(() => {
  previous = document.activeElement as HTMLElement | null
  while (previous?.shadowRoot?.activeElement) previous = previous.shadowRoot.activeElement as HTMLElement
  panel.value?.querySelector<HTMLElement>('[aria-current="page"]')?.focus({ preventScroll: true })
})
onBeforeUnmount(() => { if (previous?.isConnected) previous.focus({ preventScroll: true }) })
watch(active, async () => {
  await nextTick()
  body.value?.scrollTo(0, 0)
  if (!panel.value?.matches(':focus-within')) panel.value?.focus({ preventScroll: true })
})
</script>

<template>
  <div class="nbs-backdrop" @click.self.stop="emit('close')" @pointerdown.stop @pointerup.stop @mousedown.stop @mouseup.stop
    @dblclick.stop @keydown.stop="trapTab" @keyup.stop @wheel.stop="handleWheel" @contextmenu.stop>
    <section ref="panel" class="nbs-panel" :data-theme="settings.appearance.theme" :data-mode="settings.appearance.mode"
      role="dialog" aria-label="双语字幕设置" aria-modal="true" tabindex="-1" @click.stop>
      <aside class="nbs-sidebar">
        <div class="nbs-brand"><span><PanelIcon name="subtitles" /></span>FlixCue</div>
        <nav aria-label="设置分类">
          <button v-for="item in sections" :key="item.id" type="button" :aria-current="active === item.id ? 'page' : undefined"
            @click="active = item.id"><PanelIcon :name="item.id" />{{ item.label }}</button>
        </nav>
        <div class="nbs-save" role="status" :class="{ 'nbs-error': storageError }">
          <PanelIcon name="cloud" />{{ storageError ? '设置保存失败' : saving ? '正在保存…' : '设置自动保存' }}
        </div>
      </aside>
      <div class="nbs-main">
        <header class="nbs-panel-head">
          <h2>{{ sections.find(s => s.id === active)?.title }}</h2>
          <label class="nbs-switch"><span>启用双语字幕</span><input v-model="settings.enabled" type="checkbox" role="switch" /></label>
          <button type="button" class="nbs-close" aria-label="关闭设置" @click="emit('close')"><PanelIcon name="close" /></button>
        </header>
        <div ref="body" class="nbs-panel-body">
          <SubtitlePreview v-if="active === 'style' || active === 'subtitles'" :settings="settings.layout" />
          <template v-if="active === 'subtitles'">
            <div v-if="watchPage" class="nbs-form-grid nbs-tracks">
              <section v-for="(slot, index) in slots" :key="slot" class="nbs-card" :aria-label="`${names[slot]}设置`">
                <div class="nbs-row"><h3><i :style="{ background: slot === 'original' ? settings.layout.originalColor : settings.layout.translationColor }" />{{ names[slot] }}</h3>
                  <small class="nbs-summary" aria-live="polite">{{ settings.enabled ? summary[index] : '未启用' }}</small>
                </div>
                <label>来源
                  <select v-model="settings[slot].kind" :aria-label="`${names[slot]}来源`" @change="changeKind(slot)">
                    <option value="netflix">Netflix 字幕轨道</option>
                    <option v-if="slot === 'translation'" value="translation">翻译服务</option>
                    <option value="local">本地字幕文件</option>
                    <option value="none">不显示{{ names[slot] }}</option>
                  </select>
                </label>
                <template v-if="settings[slot].kind === 'netflix' || settings[slot].kind === 'local'">
                  <label>字幕轨道
                    <select :value="trackValue(slot)" :aria-label="`${names[slot]}字幕轨道`" @change="settings[slot].trackId = ($event.target as HTMLSelectElement).value">
                      <option value="">{{ settings[slot].kind === 'netflix' ? autoLabel(slot) : '请导入文件' }}</option>
                      <TrackOptions :tracks="tracksBySlot[slot]" />
                    </select>
                  </label>
                  <template v-if="settings[slot].kind === 'netflix'">
                    <small v-if="settings[slot].trackId && !trackValue(slot) && autoPair[slot]">本集缺少所选版本，已保留原偏好。</small>
                    <TrackActions v-if="settings.enabled" :track="tracksBySlot[slot].find(t => t.id === autoPair[slot])"
                      :status="progress.get(autoPair[slot])" :can-follow="autoPair[slot === 'original' ? 'translation' : 'original'] !== DOM_TRACK"
                      @request="emit('requestTrack', slot)" @follow="emit('follow', slot)" />
                  </template>
                  <label v-else class="nbs-file"><PanelIcon name="upload" />导入{{ names[slot] }}字幕
                    <input type="file" :aria-label="`导入${names[slot]}字幕`" accept=".srt,.vtt,.ttml,.dfxp,.xml,.json,text/plain,application/xml" @change="onFileChange($event, slot)" />
                  </label>
                </template>
                <template v-if="settings[slot].kind === 'translation'">
                  <p>生成翻译会将整条原文分批发送至所选服务，可能产生费用。</p>
                  <button class="nbs-link" type="button" @click="active = 'translation'">配置翻译服务 <PanelIcon name="arrow" /></button>
                  <button class="nbs-primary" type="button" @click="$event.isTrusted && emit('generateTranslation')">
                    {{ translating ? '停止翻译' : '生成或刷新翻译' }}
                  </button>
                </template>
              </section>
            </div>
            <p v-else class="nbs-card">播放影片后可选择原文和译文轨道、导入字幕文件或生成翻译。</p>
            <div class="nbs-row nbs-quick"><small>{{ settings.layout.order === 'original-first' ? '原文在上，译文在下' : '译文在上，原文在下' }}</small>
              <button class="nbs-link" type="button" @click="active = 'style'">调整样式 <PanelIcon name="arrow" /></button>
            </div>
          </template>
          <SubtitleStyle v-else-if="active === 'style'" :layout="settings.layout" />
          <template v-else-if="active === 'timing'">
            <section class="nbs-card">
              <h3>时间偏移</h3><p>正数让字幕延后，负数让字幕提前。每 1,000 毫秒为 1 秒。</p>
              <div class="nbs-form-grid">
                <label>原文偏移（毫秒）<input v-model.number="settings.timing.originalOffsetMs" type="number" min="-10000" max="10000" step="50" /></label>
                <label>译文偏移（毫秒）<input v-model.number="settings.timing.translationOffsetMs" type="number" min="-10000" max="10000" step="50" /></label>
              </div>
              <button type="button" class="nbs-link" @click="settings.timing.originalOffsetMs = settings.timing.translationOffsetMs = 0">两轨偏移归零</button>
            </section>
            <section class="nbs-card"><h3>字幕对齐</h3>
              <label>配对容差（毫秒）<input v-model.number="settings.timing.mergeGapMs" type="number" min="0" max="5000" step="50" /></label>
              <label class="nbs-switch">合并换行与多余空格<input v-model="settings.timing.preprocessText" type="checkbox" role="switch" /></label>
            </section>
          </template>
          <template v-else-if="active === 'translation'">
            <section class="nbs-card">
              <h3>自定义 HTTP 接口</h3><p>接口接收 texts 数组并返回 translations 数组。仅在播放页点击生成时发送字幕。</p>
              <label>接口地址<input v-model.trim="settings.translationService.endpoint" type="url" placeholder="https://example.com/translate" @input="settings.translationService.apiKey = ''" /></label>
              <div class="nbs-row"><button type="button" class="nbs-panel__secondary-button" @click="setKey">{{ settings.translationService.apiKey ? '修改或删除密钥' : '设置 API Key（可选）' }}</button>
                <small>密钥以明文保存在脚本管理器中。修改地址会清除密钥。</small></div>
            </section>
            <section class="nbs-form-grid">
              <label>原文语言<input v-model="settings.translationService.sourceLanguage" type="text" placeholder="en" /></label>
              <label>目标语言<input v-model="settings.translationService.targetLanguage" type="text" placeholder="zh-CN" /></label>
              <label>模型<input v-model="settings.translationService.model" type="text" placeholder="可选" /></label>
              <label>每批句数<input v-model.number="settings.translationService.batchSize" type="number" min="1" max="100" /></label>
            </section>
            <button v-if="watchPage" type="button" class="nbs-link" @click="active = 'subtitles'">返回字幕来源 <PanelIcon name="arrow" /></button>
          </template>
          <PlaybackOptions v-else-if="active === 'playback'" :watch-page="watchPage" :info="playback" :preferences="settings.playback" />
          <AppearanceOptions v-else-if="active === 'appearance'" :appearance="settings.appearance" />
          <template v-else-if="active === 'advanced'">
            <section class="nbs-card">
              <h3>播放快捷键</h3>
              <div class="nbs-form-grid">
                <label>打开设置<input v-model.trim="settings.shortcuts.togglePanel" type="text" placeholder="Alt+KeyB" /></label>
                <label>字幕开关<input v-model.trim="settings.shortcuts.toggleSubtitles" type="text" placeholder="Alt+KeyS" /></label>
              </div>
            </section>
            <section class="nbs-card"><h3>兼容性与调试</h3>
              <label class="nbs-switch">显示兼容性提示<input v-model="settings.advanced.showCompatibilityWarnings" type="checkbox" role="switch" /></label>
              <label class="nbs-switch">启用调试模式<input v-model="settings.advanced.debug" type="checkbox" role="switch" /></label>
            </section>
            <div class="nbs-row"><div>字幕缓存 · {{ subtitleCacheSize }} 条轨道<p>只在当前页面保留，刷新即清空。</p></div>
              <button class="nbs-panel__secondary-button" type="button" :disabled="!subtitleCacheSize" @click="emit('clearSubtitles')">清理字幕缓存</button></div>
            <div class="nbs-row"><span>翻译缓存 · {{ cacheSize }} 条</span><button class="nbs-panel__secondary-button" type="button" @click="emit('clearCache')">清理翻译缓存</button></div>
            <div class="nbs-row"><small>重置所有设置，包括翻译服务和密钥。</small><button class="nbs-danger" type="button" @click="emit('reset')">恢复默认设置</button></div>
          </template>
        </div>
      </div>
    </section>
  </div>
</template>
