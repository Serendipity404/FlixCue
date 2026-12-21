import { onBeforeUnmount, ref, shallowReactive, watch, type Ref } from 'vue'
import type { NetflixAdapterState } from '@/models/settings'
import type { SubtitleTrack, TrackLoadState } from '@/models/subtitle'
import { DOM_TRACK, type NetflixAdapter } from '@/services/netflix/NetflixAdapter'
import { NetflixTrackCache } from '@/services/netflix/NetflixTrackCache'
import { NativeSelectionChanged } from '@/services/netflix/pageBridge'
import type { SubtitleSourceManager } from '@/services/subtitles/SubtitleSourceManager'

export function useNetflixSubtitles(
  adapter: NetflixAdapter,
  state: Readonly<Ref<NetflixAdapterState>>,
  selected: Readonly<Ref<{ enabled: boolean, ids: string[] }>>,
  sources: SubtitleSourceManager,
  loaded: Ref<SubtitleTrack[]>,
  warn: (message: string) => void,
) {
  const cache = new NetflixTrackCache()
  const cacheSize = ref(0)
  const progress = shallowReactive(new Map<string, TrackLoadState>())
  const jobs = new Map<string, AbortController>()
  const keys = new Map<string, string>()

  function forget(id: string) {
    jobs.get(id)?.abort()
    jobs.delete(id)
    keys.delete(id)
    progress.delete(id)
    if (sources.getTrack(id)) {
      sources.removeTrack(id)
      loaded.value = sources.allTracks
    }
  }

  function stop() {
    for (const id of keys.keys()) forget(id)
  }
  onBeforeUnmount(stop)

  async function load(id: string, key: string, viaPlayer: boolean) {
    const job = new AbortController()
    const { signal } = job
    const episode = state.value.episodeKey
    jobs.set(id, job)
    const current = () => !signal.aborted && episode === state.value.episodeKey &&
      selected.value.enabled && selected.value.ids.includes(id)
    const report = (status: TrackLoadState) => { if (current()) progress.set(id, status) }
    try {
      if (viaPlayer) {
        report({ phase: 'queued' })
        // Let quick successive choices settle before touching the native subtitle menu.
        await new Promise(resolve => setTimeout(resolve, 200))
        if (!current()) return
        await adapter.requestTrack(id, signal, () => report({ phase: 'player' }))
        if (!current()) return
        adapter.refreshTracks()
      }
      if (!current()) return
      const payload = await adapter.loadTrack(id, signal, attempt => report({ phase: 'download', attempt }))
      if (!current() || payload.episodeKey !== episode || payload.track.id !== id) return
      report({ phase: 'parsing' })
      const track = sources.ingestNetflixPayload(payload, false)
      cache.set(key, track)
      cacheSize.value = cache.size
      loaded.value = sources.allTracks
      progress.delete(id)
    } catch (error) {
      if (!current()) return
      const phase = progress.get(id)?.phase
      const message = error instanceof NativeSelectionChanged ? '原生字幕已手动更改，已保留你的选择。' :
        phase === 'parsing' ? '文件中没有可用的文本字幕。请重试或选择其他轨道。' :
        phase === 'download' ? '已取得文件地址，但整轨读取失败。请检查网络后重试。' :
        '播放器尚未提供整轨文件。请确认视频能正常播放，再重试。'
      report({ phase: 'failed', message })
      const label = state.value.tracks.find(t => t.id === id)?.label ?? 'Netflix'
      warn(`${label} 字幕未加载。可在「字幕」设置中重试。`)
    } finally {
      if (jobs.get(id) === job) jobs.delete(id)
    }
  }

  function sync() {
    const wanted = new Set(selected.value.ids)
    for (const id of keys.keys()) {
      // A visibility toggle should cancel pending work without invalidating a completed translation.
      if (!wanted.has(id) || (!selected.value.enabled && !sources.getTrack(id))) forget(id)
    }
    if (!selected.value.enabled) return
    for (const id of wanted) {
      const track = state.value.tracks.find(t => t.id === id)
      if (!track || id === DOM_TRACK || track.availability === 'image') continue
      const key = adapter.trackCacheKey(id)
      if (!key) continue
      if (keys.get(id) !== key) {
        forget(id)
        keys.set(id, key)
      }
      if (jobs.has(id) || sources.getTrack(id) || progress.get(id)?.phase === 'failed') continue
      const cached = cache.get(key)
      if (cached) {
        sources.addTrack(cached)
        loaded.value = sources.allTracks
        progress.set(id, { phase: 'cached' })
      } else if (track.availability === 'waiting' && state.value.catalogPending) {
        progress.set(id, { phase: 'preparing' })
      } else {
        void load(id, key, track.availability === 'waiting')
      }
    }
  }
  watch([state, selected], sync, { immediate: true })

  function retry(id: string) {
    if (progress.get(id)?.phase !== 'failed' || !selected.value.enabled || !selected.value.ids.includes(id)) return
    progress.delete(id)
    adapter.refreshTracks()
    sync()
  }

  function clearCache() {
    cache.clear()
    cacheSize.value = 0
    for (const [id, status] of progress) if (status.phase === 'cached') progress.delete(id)
  }
  return { progress, retry, cacheSize, clearCache, stop }
}
