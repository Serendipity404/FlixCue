import { computed, onBeforeUnmount, ref, watch, type Ref } from 'vue'
import type { BilingualCue, SubtitleTrack } from '@/models/subtitle'
import type { PlayerSnapshot, TimingSettings } from '@/models/settings'
import { getCurrentBilingualCue } from '@/services/subtitles/timing'
import { mergeSubtitleTracks } from '@/services/subtitles/trackMerger'

export function useSubtitleSync(
  player: Ref<PlayerSnapshot>,
  originalTrack: Ref<SubtitleTrack | undefined>,
  translationTrack: Ref<SubtitleTrack | undefined>,
  timing: Ref<TimingSettings>,
) {
  const currentTime = ref(0)
  const attached = computed(() => player.value.video)
  const playing = ref(false)
  let animationFrame: number | null = null
  let attachedVideo: HTMLVideoElement | null = null
  const listeners: Array<[keyof HTMLMediaElementEventMap, EventListener]> = []

  const cues = computed<BilingualCue[]>(() => mergeSubtitleTracks(originalTrack.value, translationTrack.value, {
    mergeGapMs: timing.value.mergeGapMs,
    originalOffsetMs: timing.value.originalOffsetMs,
    translationOffsetMs: timing.value.translationOffsetMs,
  }))
  const activeCue = computed(() => getCurrentBilingualCue(cues.value, currentTime.value))

  function updateTime(): void {
    const video = attached.value
    if (!video) {
      currentTime.value = 0
      playing.value = false
      return
    }
    currentTime.value = video.currentTime
    playing.value = !video.paused
  }

  function stopAnimationLoop(): void {
    if (animationFrame !== null) window.cancelAnimationFrame(animationFrame)
    animationFrame = null
  }

  function animationLoop(): void {
    updateTime()
    if (playing.value) animationFrame = window.requestAnimationFrame(animationLoop)
    else animationFrame = null
  }

  function startAnimationLoop(): void {
    if (animationFrame === null) animationFrame = window.requestAnimationFrame(animationLoop)
  }

  function detachVideo(): void {
    stopAnimationLoop()
    if (!attachedVideo) return
    for (const [eventName, listener] of listeners) attachedVideo.removeEventListener(eventName, listener)
    listeners.length = 0
    attachedVideo = null
  }

  function attachVideo(video: HTMLVideoElement | null): void {
    detachVideo()
    currentTime.value = 0
    playing.value = false
    if (!video) return

    attachedVideo = video
    const onPlayback = () => {
      updateTime()
      if (playing.value) startAnimationLoop()
      else stopAnimationLoop()
    }
    const events: Array<keyof HTMLMediaElementEventMap> = ['timeupdate', 'play', 'pause', 'seeking', 'seeked', 'ratechange']
    for (const eventName of events) {
      const listener = eventName === 'play' || eventName === 'pause' ? onPlayback : updateTime
      video.addEventListener(eventName, listener)
      listeners.push([eventName, listener])
    }
    updateTime()
    if (playing.value) startAnimationLoop()
  }

  watch(attached, attachVideo, { immediate: true })
  watch(() => player.value.currentTime, (time) => {
    if (!attachedVideo) currentTime.value = time
  })

  onBeforeUnmount(detachVideo)

  return {
    currentTime,
    playing,
    cues,
    activeCue,
    refresh: updateTime,
    getCueAt: (time: number) => getCurrentBilingualCue(cues.value, time),
  }
}
