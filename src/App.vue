<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch, watchEffect } from 'vue'
import type { NetflixAdapterState, NetflixSubtitlePayload } from '@/models/settings'
import type { SubtitleTrack, SubtitleTrackDescriptor } from '@/models/subtitle'
import type { NetflixPageBridge } from '@/services/netflix/pageBridge'
import { debugLog, getSubtitleRecoveryMessage } from '@/services/netflix/compatibility'
import { NetflixAdapter, defaultNetflixPair, DOM_TRACK, fallback } from '@/services/netflix/NetflixAdapter'
import { SubtitleSourceManager, type SourceSlot } from '@/services/subtitles/SubtitleSourceManager'
import { TranslationCache } from '@/services/translation/TranslationCache'
import { useNetflixSubtitles } from '@/composables/useNetflixSubtitles'
import { usePlayback } from '@/composables/usePlayback'
import { usePlayerControls } from '@/composables/usePlayerControls'
import { useSettings } from '@/composables/useSettings'
import { useStatusMessages } from '@/composables/useStatus'
import { useSubtitleSync } from '@/composables/useSubtitleSync'
import QualityMenu from '@/components/QualityMenu.vue'
import SettingsPanel from '@/components/SettingsPanel.vue'
import StatusToast from '@/components/StatusToast.vue'
import SubtitleOverlay from '@/components/SubtitleOverlay.vue'

const props = defineProps<{ bridge: NetflixPageBridge, isolated: boolean }>()
const { settings, ready, saving, storageError, reset } = useSettings()
const { messages, push, dismiss, clear } = useStatusMessages()
const adapter = new NetflixAdapter(props.bridge)
const sources = new SubtitleSourceManager()
const cache = new TranslationCache()
const state = shallowRef(adapter.getState())
const player = computed(() => state.value.player)
const playback = usePlayback(props.bridge, state, settings, ready)
const panelOpen = ref(false)
function openPanel() { panelOpen.value = true }
function toggleSubtitles() { settings.value.enabled = !settings.value.enabled }
watch(ready, (loaded, _, cleanup) => {
  if (!loaded || typeof GM_registerMenuCommand !== 'function') return
  const ids: (string | number)[] = []
  try {
    ids.push(GM_registerMenuCommand('打开双语字幕设置', openPanel))
    ids.push(GM_registerMenuCommand('启用／禁用双语字幕', toggleSubtitles))
  } catch { /* Some managers disable menu commands. Keep the player entry and shortcuts. */ }
  cleanup(() => {
    if (typeof GM_unregisterMenuCommand !== 'function') return
    for (const id of ids) GM_unregisterMenuCommand(id)
  })
})
watch(panelOpen, open => { if (open && state.value.episodeKey) adapter.refreshTracks() })
const cacheSize = ref(cache.size)
const loaded = shallowRef<SubtitleTrack[]>([])
const translating = ref(false)
const controlTarget = usePlayerControls(computed(() => state.value.episodeKey ? player.value.container : null))
let episode = new AbortController()
let translationJob: AbortController | undefined
const slots = ['original', 'translation'] as const
const catalog = computed(() => {
  const tracks = state.value.tracks
  return state.value.episodeKey && !tracks.some(t => t.id === DOM_TRACK) &&
    slots.some(slot => settings.value[slot].trackId === DOM_TRACK) ? [...tracks, fallback] : tracks
})
const descriptors = computed<SubtitleTrackDescriptor[]>(() => [
  ...catalog.value,
  ...loaded.value.filter(t => t.source !== 'netflix'),
])
const pair = computed(() => {
  const { original, translation } = settings.value
  const match = defaultNetflixPair(catalog.value, original.kind === 'netflix' ? original.trackId : '',
    translation.kind === 'netflix' ? translation.trackId : '', original.kind === 'netflix')
  // An initial partial manifest must not replace a saved language before the player is ready.
  if (state.value.catalogPending) {
    for (const slot of slots) {
      const { kind, trackId } = settings.value[slot]
      if (kind === 'netflix' && trackId && match[slot] !== trackId) match[slot] = ''
    }
  }
  return match
})

function selectedId(slot: SourceSlot) {
  const { kind, trackId } = settings.value[slot]
  return kind === 'netflix' ? pair.value[slot] : trackId
}

const selectedNetflix = computed(() => ({
  enabled: ready.value && settings.value.enabled && !!state.value.episodeKey,
  ids: slots.filter(slot => settings.value[slot].kind === 'netflix').map(selectedId).filter(id => id && id !== DOM_TRACK),
}))
const { progress, retry, cacheSize: subtitleCacheSize, clearCache: clearSubtitles, stop: stopDownloads } =
  useNetflixSubtitles(adapter, state, selectedNetflix, sources, loaded, message => {
    if (!panelOpen.value) push(message, 'warning', 8500)
  })

function selection(slot: SourceSlot) {
  // Incoming live captions must not rebuild a selected full-length timeline.
  const raw = computed(() => {
    const { kind } = settings.value[slot]
    const id = selectedId(slot)
    return loaded.value.find(t => t.id === id && t.source === kind)
  })
  return computed(() => {
    const track = raw.value
    if (!track || !settings.value.timing.preprocessText) return track
    return { ...track, cues: track.cues.map(c => ({ ...c, text: c.text.replace(/\s+/g, ' ') })) }
  })
}
const original = selection('original')
const translation = selection('translation')
const { activeCue } = useSubtitleSync(player, original, translation, computed(() => settings.value.timing))
const visible = computed(() => !!state.value.episodeKey && ready.value && settings.value.enabled && !!player.value.video)
const trackSummary = computed(() => slots.map(slot => {
  const { kind } = settings.value[slot]
  if (kind === 'none') return '已关闭'
  const id = selectedId(slot)
  const track = descriptors.value.find(t => t.source === kind && t.id === id)
  if (kind === 'netflix' && !track && state.value.catalogPending) return '正在获取字幕目录…'
  if (!track) return kind === 'local' ? '请导入文件' : kind === 'translation' ? '请生成翻译' : '无可用轨道'
  const phase = progress.get(id)?.phase
  if (phase === 'failed') return `${track.language} 加载失败`
  if (phase && phase !== 'cached') return `${track.language} 加载中…`
  if (id === DOM_TRACK) return '跟随画面'
  const count = loaded.value.find(t => t.id === id)?.cues.length
  if (!count) return '准备加载…'
  return `${track.language} · ${count} 句${phase === 'cached' ? ' · 缓存' : ''}`
}))

// Hide duplicate native captions, including temporary language switches during loading.
watchEffect((onCleanup) => {
  if (!visible.value || !(original.value || translation.value || [...progress.values()].some(s => s.phase === 'player'))) return
  const style = document.createElement('style')
  style.textContent = ':is(.watch-video, [data-uia="watch-video"], [data-uia="player"]) :is(.player-timedtext, [data-uia="subtitle-text"], [data-uia="caption-text"]) { opacity: 0 !important }'
  document.head.append(style)
  onCleanup(() => style.remove())
})

function ingest(payload: NetflixSubtitlePayload) {
  if (payload.episodeKey !== state.value.episodeKey) return
  if (payload.raw == null) sources.removeTrack(payload.track.id)
  else {
    try { sources.ingestNetflixPayload(payload, false) }
    catch (error) {
      if (payload.track.id !== DOM_TRACK) throw error
      sources.removeTrack(DOM_TRACK)
    }
  }
  loaded.value = sources.allTracks
}

function handleState(next: NetflixAdapterState) {
  if (state.value.episodeKey !== next.episodeKey) {
    episode.abort()
    episode = new AbortController()
    translationJob?.abort()
    stopDownloads()
    sources.clear()
    loaded.value = []
    panelOpen.value = false
    clear()
  } else if (state.value.player.video !== next.player.video && sources.getTrack(DOM_TRACK)) {
    sources.removeTrack(DOM_TRACK)
    loaded.value = sources.allTracks
  }
  state.value = next
  debugLog(settings.value.advanced.debug, 'Player state', { status: next.status, tracks: next.tracks.length })
}

function clearSubtitleCache() {
  clearSubtitles()
  push('字幕缓存已清理，正在显示的字幕会保留。', 'success')
}
function followNative(slot: SourceSlot) {
  settings.value[slot] = { kind: 'netflix', trackId: DOM_TRACK }
  push('请在 Netflix 原生字幕菜单选择语言。跟随模式只能显示一条实时字幕。', 'info', 7500)
}

watch([visible, () => state.value.episodeKey, () => state.value.tracks.some(t => !t.isForced && t.id !== DOM_TRACK),
  () => settings.value.advanced.showCompatibilityWarnings], (_, __, cleanup) => {
  if (!visible.value || !settings.value.advanced.showCompatibilityWarnings) return
  if (!props.isolated) push('当前环境使用兼容样式，播放器样式可能影响面板。', 'warning')
  if (!state.value.tracks.some(t => !t.isForced && t.id !== DOM_TRACK)) {
    const timer = window.setTimeout(() => {
      if (slots.some(s => settings.value[s].kind === 'netflix')) {
        push('未找到完整字幕轨道。可开启 Netflix 原生字幕跟随画面，或导入本地字幕。', 'warning', 9000)
      }
    }, 7000)
    cleanup(() => window.clearTimeout(timer))
  }
})

async function importLocalFile(slot: SourceSlot, file: File) {
  if (!state.value.episodeKey) return
  const signal = episode.signal
  try {
    const service = settings.value.translationService
    const language = slot === 'original' ? service.sourceLanguage : service.targetLanguage
    const track = await sources.importLocalFile(file, slot, language, false, signal)
    if (signal.aborted) return
    settings.value[slot] = { kind: 'local', trackId: track.id }
    loaded.value = sources.allTracks
    push(`已导入 ${track.cues.length} 句字幕。`, 'success')
  } catch (error) {
    if (!signal.aborted) push(getSubtitleRecoveryMessage(error), 'error', 8000)
  }
}

// Re-importing a different file reuses the local slot ID. Invalidate by track
// identity as well as service settings so old translations cannot follow it.
watch([original, () => settings.value.translation.kind, () => settings.value.translationService.targetLanguage,
  () => settings.value.translationService.sourceLanguage, () => settings.value.translationService.endpoint,
  () => settings.value.translationService.model, () => settings.value.translationService.apiKey], () => {
  translationJob?.abort()
  if (settings.value.translation.kind === 'translation') settings.value.translation.trackId = ''
})
async function generateTranslation() {
  if (!state.value.episodeKey) return
  if (translating.value) { translationJob?.abort(); return }
  const source = original.value
  if (!source || source.id === DOM_TRACK) {
    push('翻译需要完整的原文轨道。请选择 Netflix 文本轨道或导入本地字幕。', 'warning')
    return
  }
  const config = { ...settings.value.translationService }
  if (!config.endpoint.trim() || !config.targetLanguage.trim()) {
    push('请先填写翻译服务接口地址和目标语言。', 'warning')
    return
  }
  const job = translationJob = new AbortController()
  translating.value = true
  const message = push(`正在翻译 ${source.cues.length} 句字幕…`, 'info', 0)
  try {
    const track = await sources.createTranslation(source, config, cache, undefined, job.signal)
    if (job.signal.aborted) return
    settings.value.translation.trackId = track.id
    loaded.value = sources.allTracks
    push(`翻译完成，共处理 ${track.cues.length} 句。`, 'success')
  } catch {
    if (!job.signal.aborted) push('翻译失败。请检查接口地址、网络、跨域权限、密钥和返回的译文数量。', 'error', 9000)
  } finally {
    cacheSize.value = cache.size
    translating.value = false
    translationJob = undefined
    dismiss(message)
  }
}

function clearCache() {
  translationJob?.abort()
  cache.clear()
  cacheSize.value = 0
  push('翻译缓存已清理。', 'success')
}
function matches(event: KeyboardEvent, shortcut: string) {
  const parts = shortcut.toLowerCase().split('+').map(s => s.trim())
  const key = parts.pop()
  return (key === event.code.toLowerCase() || key === event.key.toLowerCase()) &&
    parts.includes('alt') === event.altKey && parts.includes('ctrl') === event.ctrlKey &&
    parts.includes('shift') === event.shiftKey && parts.includes('meta') === event.metaKey
}
function handleKeydown(event: KeyboardEvent) {
  if (!ready.value || event.repeat) return
  if (event.key === 'Escape' && panelOpen.value) panelOpen.value = false
  else if (!state.value.episodeKey) return
  else if ((event.composedPath()[0] as HTMLElement)?.matches?.('input, select, textarea, [contenteditable]')) return
  else if (matches(event, settings.value.shortcuts.togglePanel)) panelOpen.value = !panelOpen.value
  else if (matches(event, settings.value.shortcuts.toggleSubtitles)) toggleSubtitles()
  else return
  event.preventDefault()
  event.stopPropagation()
}

onMounted(() => {
  adapter.on('state', handleState)
  adapter.on('payload', ingest)
  adapter.start()
  window.addEventListener('keydown', handleKeydown, true)
})
onBeforeUnmount(() => {
  episode.abort()
  translationJob?.abort()
  adapter.stop()
  window.removeEventListener('keydown', handleKeydown, true)
  clear()
})
</script>

<template>
  <div v-if="ready" class="nbs-app-root">
    <QualityMenu v-if="state.episodeKey && settings.playback.qualityPosition !== 'hidden'" :key="state.episodeKey"
      :target="controlTarget" :preferences="settings.playback" :info="playback" :player="player"
      :appearance="settings.appearance" :panel-open="panelOpen" />
    <Teleport v-if="controlTarget" :to="controlTarget">
      <button class="nbs-player-button" type="button" aria-label="打开双语字幕设置" aria-haspopup="dialog"
        :aria-expanded="panelOpen" @click.stop="openPanel" @pointerdown.stop @mousedown.stop @dblclick.stop @keydown.stop @keyup.stop>
        <svg aria-hidden="true" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <rect x="2.5" y="5" width="27" height="22" rx="3" />
          <path d="M7 20l4-10 4 10m-6.8-3h5.6m4-5h8m-4-2v2m2.4 0c-.6 4-3 6.8-6.2 8m1.5-5.5c1.1 2.8 3.3 4.5 6.1 5.5" stroke-width="1.75" />
        </svg>
        <span aria-hidden="true">双语字幕</span>
      </button>
    </Teleport>
    <SubtitleOverlay v-if="state.episodeKey" :cue="activeCue" :settings="settings.layout" :player="player" :visible="visible" />
    <SettingsPanel v-if="panelOpen" :watch-page="!!state.episodeKey" :settings="settings" :playback="playback" :tracks="descriptors" :cache-size="cacheSize"
      :saving="saving" :storage-error="storageError" :translating="translating" :summary="trackSummary"
      :progress="progress" :auto-pair="pair" :subtitle-cache-size="subtitleCacheSize" @clear-subtitles="clearSubtitleCache"
      @request-track="retry(selectedId($event))" @follow="followNative"
      @close="panelOpen = false" @import-file="importLocalFile"
      @generate-translation="generateTranslation" @clear-cache="clearCache" @reset="reset" />
    <StatusToast :messages="messages" @dismiss="dismiss" />
  </div>
</template>
