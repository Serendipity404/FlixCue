interface CachedTranslation {
  text: string
  createdAt: number
}

const CACHE_KEY = 'nbs.translation-cache.v1'
const MAX_ENTRIES = 5000
const fallbackStorage = new Map<string, string>()

export function createTranslationCacheKey(
  sourceLanguage: string,
  targetLanguage: string,
  text: string,
  model = '',
): string {
  let hash = 2166136261
  for (const character of `${sourceLanguage}|${targetLanguage}|${model}|${text}`) {
    hash ^= character.charCodeAt(0)
    hash = Math.imul(hash, 16777619)
  }
  return `${(hash >>> 0).toString(16)}:${sourceLanguage}:${targetLanguage}`
}

export class TranslationCache {
  private entries = new Map<string, CachedTranslation>()

  constructor(private readonly persist = true) {
    this.load()
  }

  get(key: string): string | undefined {
    return this.entries.get(key)?.text
  }

  set(key: string, text: string): void {
    this.setMany([[key, text]])
  }

  setMany(values: Array<[string, string]>): void {
    for (const [key, text] of values) this.entries.set(key, { text, createdAt: Date.now() })
    this.trim()
    this.persistToStorage()
  }

  clear(): void {
    this.entries.clear()
    this.persistToStorage()
  }

  get size(): number {
    return this.entries.size
  }

  private trim(): void {
    if (this.entries.size <= MAX_ENTRIES) return
    const oldest = [...this.entries.entries()]
      .sort((left, right) => left[1].createdAt - right[1].createdAt)
      .slice(0, this.entries.size - MAX_ENTRIES)
    for (const [key] of oldest) this.entries.delete(key)
  }

  private load(): void {
    if (!this.persist) return
    try {
      const raw = typeof GM_getValue === 'function' ? GM_getValue<string>(CACHE_KEY) : fallbackStorage.get(CACHE_KEY)
      if (!raw) return
      const parsed = JSON.parse(raw) as Record<string, CachedTranslation>
      for (const [key, value] of Object.entries(parsed)) {
        if (value && typeof value.text === 'string' && Number.isFinite(value.createdAt)) {
          this.entries.set(key, value)
        }
      }
      this.trim()
    } catch {
      this.entries.clear()
    }
  }

  private persistToStorage(): void {
    if (!this.persist) return
    const value = JSON.stringify(Object.fromEntries(this.entries))
    try {
      if (typeof GM_setValue === 'function') GM_setValue(CACHE_KEY, value)
      else fallbackStorage.set(CACHE_KEY, value)
    } catch {
      // Storage quotas and privacy mode should not interrupt subtitle playback.
    }
  }
}
