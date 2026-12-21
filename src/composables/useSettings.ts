import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { UserSettings } from '@/models/settings'
import { defaultSettings, settingsStore } from '@/storage/settingsStore'

export function useSettings() {
  const settings = ref<UserSettings>(defaultSettings())
  const ready = ref(false)
  const saving = ref(false)
  const storageError = ref(false)
  let saveTimer: number | null = null

  async function load(): Promise<void> {
    try { settings.value = await settingsStore.load() }
    catch { storageError.value = true }
    ready.value = true
  }

  async function saveNow(): Promise<void> {
    if (!ready.value) return
    saving.value = true
    try {
      await settingsStore.save(settings.value)
      storageError.value = false
    } catch {
      storageError.value = true
    } finally {
      saving.value = false
    }
  }

  function scheduleSave(): void {
    if (!ready.value) return
    if (saveTimer !== null) window.clearTimeout(saveTimer)
    saveTimer = window.setTimeout(() => {
      saveTimer = null
      void saveNow()
    }, 250)
  }

  async function reset(): Promise<void> {
    settings.value = defaultSettings()
    await saveNow()
  }

  const flush = () => { if (saveTimer !== null) void saveNow() }
  onMounted(() => {
    void load()
    window.addEventListener('pagehide', flush)
  })
  watch(settings, scheduleSave, { deep: true })
  onBeforeUnmount(() => {
    window.removeEventListener('pagehide', flush)
    flush()
    if (saveTimer !== null) window.clearTimeout(saveTimer)
  })

  return {
    settings,
    ready,
    saving,
    storageError,
    load,
    saveNow,
    reset,
  }
}
