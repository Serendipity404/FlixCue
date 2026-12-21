import { computed, ref, shallowRef, watch, type Ref } from 'vue'
import { QualityController, unavailable, type QualityStatus } from '@/services/netflix/qualityControl'
import type { NetflixAdapterState, UserSettings } from '@/models/settings'
import type { NetflixPageBridge } from '@/services/netflix/pageBridge'
import { applyVolume, readPlayback, readResolution, readVolume } from '@/services/netflix/playback'
import type { Resolution } from '@/services/netflix/resolution'

export type PlaybackInfo = ReturnType<typeof usePlayback>

export function usePlayback(
  bridge: Pick<NetflixPageBridge, 'getPlaybackPlayer'>,
  state: Readonly<Ref<NetflixAdapterState>>,
  settings: Readonly<Ref<UserSettings>>,
  ready: Readonly<Ref<boolean>>,
) {
  const volume = ref<ReturnType<typeof readVolume>>()
  const volumeError = ref(false)
  const current = ref<Resolution>()
  const sizes = ref<Resolution[]>([])
  const quality = shallowRef<QualityStatus>(unavailable)
  let pendingVolume: number | undefined

  // The entry, not the video node, owns the one-time default. Editing it in
  // the panel or rebuilding this episode's controls must not change the sound.
  watch([ready, () => state.value.episodeKey], ([loaded, key]) => {
    const playback = settings.value.playback
    pendingVolume = loaded && key && playback.useDefaultVolume ? playback.volumePercent : undefined
    volumeError.value = false
  }, { immediate: true })

  watch([ready, () => state.value.episodeKey, () => state.value.player.video], ([loaded, key, video], previous, cleanup) => {
    function clearVideo() {
      current.value = undefined
      sizes.value = []
      quality.value = unavailable
      volume.value = undefined
    }
    clearVideo()
    if (!loaded || !key || !video) return
    // The old video can emit metadata after navigation. Only the matching
    // session can confirm that a reused video now belongs to the new title.
    let waitForSession = previous[1] !== key && (previous[2] === video || !!previous[1])
    let suspended = false
    const controller = new QualityController()
    function sync() {
      if (suspended || !video?.isConnected || key !== state.value.episodeKey || video !== state.value.player.video) return
      const player = video.readyState >= 1 ? bridge.getPlaybackPlayer(key, video) : undefined
      if (waitForSession && !player) return
      waitForSession = false
      const size = readResolution(video, player)
      if (current.value?.key !== size?.key) current.value = size
      const catalog = player ? readPlayback(player, key) : undefined
      const status = controller.update(catalog, settings.value.playback.quality, size, video)
      if (status.mode !== quality.value.mode || status.message !== quality.value.message || status.target?.key !== quality.value.target?.key) {
        quality.value = status
      }
      const nextSizes = catalog?.sizes ?? []
      if (nextSizes.length !== sizes.value.length || nextSizes.some((s, i) => s.key !== sizes.value[i].key)) {
        sizes.value = nextSizes
      }
      if (video.readyState < 1) return
      if (player && pendingVolume !== undefined) {
        const level = pendingVolume
        pendingVolume = undefined
        if (settings.value.playback.useDefaultVolume) volumeError.value = !applyVolume(player, video, level)
      }
      const next = readVolume(video, player)
      if (next.percent !== volume.value?.percent || next.muted !== volume.value.muted) volume.value = next
    }
    function emptied() { controller.release(); clearVideo() }
    function hide() { suspended = true; controller.release() }
    function show() { suspended = false; sync() }
    const unwatch = watch(() => settings.value.playback.quality, sync)
    window.addEventListener('pagehide', hide)
    window.addEventListener('pageshow', show)
    video.addEventListener('emptied', emptied)
    const events = ['loadedmetadata', 'resize', 'canplay', 'playing', 'waiting', 'pause', 'volumechange']
    for (const name of events) video.addEventListener(name, sync)
    // The page API may appear after metadata, or reuse the video across episodes.
    const timer = window.setInterval(sync, 1000)
    sync()
    cleanup(() => {
      window.clearInterval(timer)
      unwatch()
      window.removeEventListener('pagehide', hide)
      window.removeEventListener('pageshow', show)
      controller.release()
      video.removeEventListener('emptied', emptied)
      for (const name of events) video.removeEventListener(name, sync)
    })
  }, { immediate: true })

  const canChoose = computed(() => quality.value.mode !== 'unavailable' && quality.value.mode !== 'external')
  return { volume, volumeError, current, sizes, quality, canChoose }
}
