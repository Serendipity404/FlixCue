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

  it('adds independent playback defaults to v1 and resets without retaining a previous choice', () => {
    const legacy = migrateSettings({ version: 1, settings: { enabled: false, appearance: { theme: 'purple' } } })
    expect(legacy.enabled).toBe(false)
    expect(legacy.appearance.theme).toBe('purple')
    expect(legacy.playback).toEqual({ useDefaultVolume: false, volumePercent: 50, quality: 'highest', qualityPosition: 'controls' })
    const modified = defaultSettings()
    modified.playback = { useDefaultVolume: true, volumePercent: 0, quality: '608x342', qualityPosition: 'corner' }
    expect(migrateSettings({ version: 1, settings: modified }).playback).toEqual(modified.playback)
    expect(defaultSettings().playback).toEqual(legacy.playback)
  })

  it('validates playback fields separately and keeps numeric boundaries', () => {
    const read = (volumePercent: unknown, quality: unknown, qualityPosition: unknown) =>
      migrateSettings({ playback: { useDefaultVolume: 'false', volumePercent, quality, qualityPosition } }).playback
    expect(read(-20, 'auto', 'hidden')).toEqual({ useDefaultVolume: false, volumePercent: 0, quality: 'auto', qualityPosition: 'hidden' })
    expect(read(101, '3840x2160', 'invalid')).toMatchObject({ volumePercent: 100, quality: '3840x2160', qualityPosition: 'controls' })
    expect(read(12.6, '1280x720', 'corner').volumePercent).toBe(13)
    for (const bad of [null, NaN, Infinity, ['auto'], '0x0', '-1x1080', '1920x1080px', '12345x1080']) {
      expect(read(bad, bad, bad)).toEqual(defaultSettings().playback)
    }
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
