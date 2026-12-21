import { beforeEach, describe, expect, it } from 'vitest'
import { createTranslationCacheKey, TranslationCache } from '@/services/translation/TranslationCache'

describe('TranslationCache', () => {
  beforeEach(() => new TranslationCache().clear())

  it('returns stable keys and persists values across instances', () => {
    const first = new TranslationCache()
    const key = createTranslationCacheKey('en', 'zh-CN', 'hello', 'model-a')
    first.set(key, '你好')
    expect(first.get(key)).toBe('你好')

    const second = new TranslationCache()
    expect(second.get(key)).toBe('你好')
  })

  it('can clear cached results', () => {
    const cache = new TranslationCache()
    cache.set('a', 'A')
    cache.clear()
    expect(cache.size).toBe(0)
    expect(new TranslationCache().get('a')).toBeUndefined()
  })
})
