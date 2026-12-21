import { effectScope, nextTick, ref, shallowRef } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { usePlayback } from '@/composables/usePlayback'
import { defaultSettings } from '@/storage/settingsStore'
import { getPlayerSnapshot } from '@/services/netflix/playerDom'
import { findPlaybackPlayer } from '@/services/netflix/playback'

function videoNode() {
  const video = document.createElement('video')
  Object.defineProperty(video, 'readyState', { value: 4, configurable: true })
  return video
}

const scopes = new Set<ReturnType<typeof effectScope>>()
afterEach(() => {
  for (const scope of scopes) scope.stop()
  scopes.clear()
  document.body.replaceChildren()
  vi.useRealTimers()
})

function setup(percent = 50) {
  vi.useFakeTimers()
  const root = document.createElement('div')
  const video = videoNode()
  root.append(video)
  document.body.append(root)
  const settings = ref(defaultSettings())
  settings.value.enabled = false
  settings.value.playback.useDefaultVolume = true
  settings.value.playback.volumePercent = percent
  const ready = ref(false)
  let id = '1'
  const player = {
    getMovieId: () => id,
    getElement: () => root,
    setVolume: vi.fn((value: number) => { video.volume = value; video.muted = false }),
    setMuted: vi.fn((value: boolean) => { video.muted = value }),
  }
  const preview = { ...player, getElement: () => document.createElement('div'), setVolume: vi.fn() }
  const videoPlayer = { getAllPlayerSessionIds: () => ['preview', 'current'],
    getVideoPlayerBySessionId: (name: string) => name === 'preview' ? preview : player }
  const page = { netflix: { appContext: { state: { playerApp: { getAPI: () => ({ videoPlayer }) } } } } } as unknown as Window
  const bridge = { getPlaybackPlayer: (key: string, v: HTMLVideoElement) => findPlaybackPlayer(page, key, v) }
  const state = shallowRef({ episodeKey: '1', player: getPlayerSnapshot(), status: 'ready' as const, message: '', tracks: [], catalogPending: false })
  const scope = effectScope()
  scopes.add(scope)
  const result = scope.run(() => usePlayback(bridge, state, settings, ready))!
  return { ...result, video, settings, ready, player, state, root, preview, scope, setEpisode(key: string) { id = key } }
}

describe('playback lifecycle without subtitles', () => {
  it.each([0, 37, 100])('applies %i%% once at readiness and preserves mute and manual changes', async percent => {
    const app = setup(percent)
    app.video.muted = true
    expect(app.player.setVolume).not.toHaveBeenCalled()
    app.ready.value = true
    await nextTick()
    expect(app.preview.setVolume).not.toHaveBeenCalled()
    expect(app.player.setVolume).toHaveBeenCalledExactlyOnceWith(percent / 100)
    expect(app.volume.value).toEqual({ percent, muted: true })
    app.video.volume = 0.12
    app.video.muted = false
    app.settings.value.playback.volumePercent = 70
    for (const name of ['volumechange', 'pause', 'seeked', 'playing', 'canplay']) app.video.dispatchEvent(new Event(name))
    expect(app.volume.value).toEqual({ percent: 12, muted: false })
    const replacement = videoNode()
    app.video.replaceWith(replacement)
    app.state.value = { ...app.state.value, player: getPlayerSnapshot() }
    await nextTick()
    await vi.advanceTimersByTimeAsync(3000)
    expect(app.player.setVolume).toHaveBeenCalledTimes(1)
    app.scope.stop()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('waits for metadata and the right episode, ignores the homepage, and handles reopening a title', async () => {
    const app = setup(15)
    Object.defineProperty(app.video, 'readyState', { value: 0, configurable: true })
    app.ready.value = true
    await nextTick()
    expect(app.player.setVolume).not.toHaveBeenCalled()
    Object.defineProperty(app.video, 'readyState', { value: 2, configurable: true })
    app.video.dispatchEvent(new Event('loadedmetadata'))
    expect(app.player.setVolume).toHaveBeenCalledExactlyOnceWith(0.15)
    app.settings.value.playback.volumePercent = 60
    const go = async (episodeKey: string) => {
      app.state.value = { ...app.state.value, episodeKey }
      await nextTick()
      await vi.advanceTimersByTimeAsync(1100)
    }
    await go('2')
    expect(app.player.setVolume).toHaveBeenCalledTimes(1)
    app.setEpisode('2')
    await vi.advanceTimersByTimeAsync(1100)
    expect(app.player.setVolume).toHaveBeenLastCalledWith(0.6)
    await go('')
    expect(app.volume.value).toBeUndefined()
    expect(app.player.setVolume).toHaveBeenCalledTimes(2)
    await go('2')
    expect(app.player.setVolume).toHaveBeenCalledTimes(3)
  })

  it('clears dimensions on a reused video, updates on a media resize and detaches former listeners', async () => {
    const app = setup()
    const setSize = (width: number, height: number) => {
      Object.defineProperties(app.video, {
        videoWidth: { value: width, configurable: true }, videoHeight: { value: height, configurable: true },
      })
      app.video.dispatchEvent(new Event('resize'))
    }
    setSize(3840, 2160)
    app.ready.value = true
    await nextTick()
    expect(app.current.value?.label).toBe('4K')
    app.state.value = { ...app.state.value, episodeKey: '2' }
    await nextTick()
    expect(app.current.value).toBeUndefined()
    // The previous session can still emit metadata while the next one loads.
    app.video.dispatchEvent(new Event('loadedmetadata'))
    await vi.advanceTimersByTimeAsync(1100)
    expect(app.current.value).toBeUndefined()
    expect(app.player.setVolume).toHaveBeenCalledTimes(1)
    app.setEpisode('2')
    setSize(960, 540)
    expect(app.current.value?.label).toBe('540p')
    app.video.dispatchEvent(new Event('emptied'))
    expect(app.current.value).toBeUndefined()
    const next = videoNode()
    app.video.replaceWith(next)
    app.state.value = { ...app.state.value, player: getPlayerSnapshot() }
    await nextTick()
    setSize(1280, 720)
    expect(app.current.value).toBeUndefined()
  })

  it('defers enabling the default to the next entry and contains player exceptions', async () => {
    const app = setup()
    app.settings.value.playback.useDefaultVolume = false
    app.ready.value = true
    await nextTick()
    app.settings.value.playback.useDefaultVolume = true
    await vi.advanceTimersByTimeAsync(2000)
    expect(app.player.setVolume).not.toHaveBeenCalled()
    app.player.setVolume.mockImplementation(() => { throw new Error('disposed') })
    app.setEpisode('2')
    app.state.value = { ...app.state.value, episodeKey: '2' }
    await nextTick()
    await vi.advanceTimersByTimeAsync(2000)
    expect(app.volumeError.value).toBe(true)
    expect(app.player.setVolume).toHaveBeenCalledTimes(1)
  })
})
