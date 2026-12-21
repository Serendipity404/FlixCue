import { describe, expect, it } from 'vitest'
import { defaultSettings, migrateSettings } from '@/storage/settingsStore'

describe('settings migration', () => {
  it('preserves a v1 track choice, transparent background and shortcuts when appearance is missing', () => {
    const migrated = migrateSettings({ version: 1, settings: {
      original: { kind: 'netflix', trackId: 'netflix:en:cc:2' },
      layout: { backgroundOpacity: 0, originalColor: '#032589' },
      shortcuts: { togglePanel: 'Alt+KeyT' },
    } })
    expect(migrated.appearance).toEqual({ theme: 'red', mode: 'dark' })
    expect(migrated.original.trackId).toBe('netflix:en:cc:2')
    expect(migrated.layout).toMatchObject({ backgroundOpacity: 0, originalColor: '#032589' })
    expect(migrated.shortcuts.togglePanel).toBe('Alt+KeyT')
  })

  it('drops unused file names from legacy settings', () => {
    const migrated = migrateSettings({ localOriginalFileName: 'original.srt', localTranslationFileName: 'translation.vtt' })
    expect(migrated).not.toHaveProperty('localOriginalFileName')
    expect(migrated).not.toHaveProperty('localTranslationFileName')
  })

  it('validates theme and color mode independently', () => {
    const read = (theme: unknown, mode: unknown) => migrateSettings({ appearance: { theme, mode } }).appearance
    expect(read('purple', 'system')).toEqual({ theme: 'purple', mode: 'system' })
    expect(read('red;display:none', 'light')).toEqual({ theme: 'red', mode: 'light' })
    expect(read('blue', ['dark'])).toEqual({ theme: 'blue', mode: 'dark' })
    expect(read('green', null)).toEqual({ theme: 'green', mode: 'dark' })
    expect(read('orange', 'light')).toEqual({ theme: 'orange', mode: 'light' })
  })

  it('fills missing values and clamps unsafe visual settings', () => {
    const migrated = migrateSettings({
      version: 0,
      enabled: false,
      layout: {
        fontSizePx: 999,
        opacity: -1,
        position: 'custom',
      },
      translationService: { batchSize: 999 },
    })
    expect(migrated.version).toBe(1)
    expect(migrated.enabled).toBe(false)
    expect(migrated.layout.fontSizePx).toBe(96)
    expect(migrated.layout.opacity).toBe(0.1)
    expect(migrated.layout.position).toBe('custom')
    expect(migrated.translationService.batchSize).toBe(100)
    expect(migrated.shortcuts.togglePanel).toBe(defaultSettings().shortcuts.togglePanel)
  })

  it('rejects invalid source values while retaining the default source', () => {
    const migrated = migrateSettings({ original: { kind: 'secret', trackId: 'x' } })
    expect(migrated.original.kind).toBe('netflix')
    expect(migrated.original.trackId).toBe('x')
  })
})
