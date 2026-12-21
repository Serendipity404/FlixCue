import {
  SETTINGS_VERSION, THEMES, COLOR_MODES, QUALITY_POSITIONS,
  type QualityPreference,
  type PersistedSettings,
  type UserSettings,
} from '@/models/settings'

const STORAGE_KEY = 'nbs.settings.v1'

export function defaultSettings(): UserSettings {
  return {
    version: SETTINGS_VERSION,
    enabled: true,
    original: {
      kind: 'netflix',
      trackId: '',
    },
    translation: {
      kind: 'netflix',
      trackId: '',
    },
    appearance: { theme: 'red', mode: 'dark' },
    playback: { useDefaultVolume: false, volumePercent: 50, quality: 'highest', qualityPosition: 'controls' },
    layout: {
      order: 'original-first',
      highlightCurrent: true,
      fontSizePx: 28,
      originalColor: '#ffffff',
      translationColor: '#ffe08a',
      fontWeight: 600,
      position: 'bottom',
      positionPercent: 78,
      maxWidthPercent: 86,
      opacity: 1,
      backgroundOpacity: 0.55,
      lineHeight: 1.3,
    },
    timing: {
      originalOffsetMs: 0,
      translationOffsetMs: 0,
      mergeGapMs: 250,
      preprocessText: true,
    },
    translationService: {
      providerId: 'custom-http',
      endpoint: '',
      apiKey: '',
      model: '',
      targetLanguage: 'zh-CN',
      sourceLanguage: 'en',
      batchSize: 20,
    },
    shortcuts: {
      togglePanel: 'Alt+KeyB',
      toggleSubtitles: 'Alt+KeyS',
    },
    advanced: {
      debug: false,
      showCompatibilityWarnings: true,
    },
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function stringOr(value: unknown, fallback: string): string {
  return typeof value === 'string' ? value : fallback
}

function numberOr(value: unknown, fallback: number, min: number, max: number): number {
  const number = Number(value)
  return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback
}

function isQuality(value: unknown): value is QualityPreference {
  if (value === 'auto' || value === 'highest') return true
  return typeof value === 'string' && /^[1-9]\d{1,3}x[1-9]\d{1,3}$/.test(value)
}

export function migrateSettings(input: unknown): UserSettings {
  const defaults = defaultSettings()
  const stored = isRecord(input) && isRecord(input.settings) ? input.settings : isRecord(input) ? input : {}
  const original = isRecord(stored.original) ? stored.original : {}
  const translation = isRecord(stored.translation) ? stored.translation : {}
  const appearance = isRecord(stored.appearance) ? stored.appearance : {}
  const playback = isRecord(stored.playback) ? stored.playback : {}
  const layout = isRecord(stored.layout) ? stored.layout : {}
  const timing = isRecord(stored.timing) ? stored.timing : {}
  const translationService = isRecord(stored.translationService) ? stored.translationService : {}
  const shortcuts = isRecord(stored.shortcuts) ? stored.shortcuts : {}
  const advanced = isRecord(stored.advanced) ? stored.advanced : {}

  const result: UserSettings = {
    ...defaults,
    version: SETTINGS_VERSION,
    enabled: typeof stored.enabled === 'boolean' ? stored.enabled : defaults.enabled,
    original: {
      kind: ['netflix', 'translation', 'local', 'none'].includes(String(original.kind))
        ? String(original.kind) as UserSettings['original']['kind']
        : defaults.original.kind,
      trackId: stringOr(original.trackId, defaults.original.trackId),
    },
    translation: {
      kind: ['netflix', 'translation', 'local', 'none'].includes(String(translation.kind))
        ? String(translation.kind) as UserSettings['translation']['kind']
        : defaults.translation.kind,
      trackId: stringOr(translation.trackId, defaults.translation.trackId),
    },
    appearance: {
      theme: THEMES.find(theme => theme === appearance.theme) ?? defaults.appearance.theme,
      mode: COLOR_MODES.find(mode => mode === appearance.mode) ?? defaults.appearance.mode,
    },
    playback: {
      useDefaultVolume: playback.useDefaultVolume === true,
      volumePercent: typeof playback.volumePercent === 'number'
        ? Math.round(numberOr(playback.volumePercent, defaults.playback.volumePercent, 0, 100))
        : defaults.playback.volumePercent,
      quality: isQuality(playback.quality) ? playback.quality : defaults.playback.quality,
      qualityPosition: QUALITY_POSITIONS.find(pos => pos === playback.qualityPosition) ?? defaults.playback.qualityPosition,
    },
    layout: {
      order: layout.order === 'translation-first' ? 'translation-first' : defaults.layout.order,
      highlightCurrent: typeof layout.highlightCurrent === 'boolean' ? layout.highlightCurrent : defaults.layout.highlightCurrent,
      fontSizePx: numberOr(layout.fontSizePx, defaults.layout.fontSizePx, 10, 96),
      originalColor: stringOr(layout.originalColor, defaults.layout.originalColor),
      translationColor: stringOr(layout.translationColor, defaults.layout.translationColor),
      fontWeight: [400, 500, 600, 700].includes(Number(layout.fontWeight))
        ? Number(layout.fontWeight) as 400 | 500 | 600 | 700
        : defaults.layout.fontWeight,
      position: ['top', 'center', 'bottom', 'custom'].includes(String(layout.position))
        ? String(layout.position) as UserSettings['layout']['position']
        : defaults.layout.position,
      positionPercent: numberOr(layout.positionPercent, defaults.layout.positionPercent, 5, 95),
      maxWidthPercent: numberOr(layout.maxWidthPercent, defaults.layout.maxWidthPercent, 30, 100),
      opacity: numberOr(layout.opacity, defaults.layout.opacity, 0.1, 1),
      backgroundOpacity: numberOr(layout.backgroundOpacity, defaults.layout.backgroundOpacity, 0, 1),
      lineHeight: numberOr(layout.lineHeight, defaults.layout.lineHeight, 1, 2.5),
    },
    timing: {
      originalOffsetMs: numberOr(timing.originalOffsetMs, defaults.timing.originalOffsetMs, -10_000, 10_000),
      translationOffsetMs: numberOr(timing.translationOffsetMs, defaults.timing.translationOffsetMs, -10_000, 10_000),
      mergeGapMs: numberOr(timing.mergeGapMs, defaults.timing.mergeGapMs, 0, 5_000),
      preprocessText: typeof timing.preprocessText === 'boolean' ? timing.preprocessText : defaults.timing.preprocessText,
    },
    translationService: {
      providerId: stringOr(translationService.providerId, defaults.translationService.providerId),
      endpoint: stringOr(translationService.endpoint, defaults.translationService.endpoint),
      apiKey: stringOr(translationService.apiKey, defaults.translationService.apiKey),
      model: stringOr(translationService.model, defaults.translationService.model),
      targetLanguage: stringOr(translationService.targetLanguage, defaults.translationService.targetLanguage),
      sourceLanguage: stringOr(translationService.sourceLanguage, defaults.translationService.sourceLanguage),
      batchSize: numberOr(translationService.batchSize, defaults.translationService.batchSize, 1, 100),
    },
    shortcuts: {
      togglePanel: stringOr(shortcuts.togglePanel, defaults.shortcuts.togglePanel),
      toggleSubtitles: stringOr(shortcuts.toggleSubtitles, defaults.shortcuts.toggleSubtitles),
    },
    advanced: {
      debug: typeof advanced.debug === 'boolean' ? advanced.debug : defaults.advanced.debug,
      showCompatibilityWarnings: typeof advanced.showCompatibilityWarnings === 'boolean'
        ? advanced.showCompatibilityWarnings
        : defaults.advanced.showCompatibilityWarnings,
    },
  }
  return result
}

export class LocalSettingsStore {
  async load(): Promise<UserSettings> {
    return typeof GM_getValue === 'function' ? migrateSettings(GM_getValue(STORAGE_KEY)) : defaultSettings()
  }

  async save(settings: UserSettings): Promise<void> {
    const value: PersistedSettings = { version: SETTINGS_VERSION, settings: migrateSettings(settings) }
    if (typeof GM_setValue !== 'function') throw new Error('Userscript storage unavailable')
    GM_setValue(STORAGE_KEY, value)
  }
}

export const settingsStore = new LocalSettingsStore()
