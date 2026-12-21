import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { runPlaybackChecks } from './playback.mjs'

// Run the production bundle on intercepted pages. No account, media or live network is needed.
const dist = new URL('../../dist/', import.meta.url)
const pkg = JSON.parse(await readFile(new URL('../package.json', dist), 'utf8'))
const script = await readFile(new URL(`${pkg.name}.user.js`, dist), 'utf8')
const meta = (await readFile(new URL(`${pkg.name}.meta.js`, dist), 'utf8')).trim()
const fieldValue = (key, header = meta) => header.match(new RegExp(`^// @${key}\\s+(.+)$`, 'm'))?.[1]
assert(script.startsWith(meta))
assert.equal(fieldValue('version'), pkg.version)
assert.equal(fieldValue('name'), 'FlixCue – Dual Subtitles and Playback Controls for Netflix')
assert.equal(fieldValue('name:ja'), 'FlixCue – Netflixの二言語字幕と再生設定')
assert.equal(fieldValue('name:zh-CN'), 'FlixCue · Netflix 双语字幕与播放控制')
assert.equal(fieldValue('name:zh-TW'), 'FlixCue · Netflix 雙語字幕與播放控制')
assert.equal(fieldValue('homepageURL'), pkg.homepage)
assert.equal(fieldValue('supportURL'), pkg.bugs.url)
assert.equal(fieldValue('namespace'), 'nbs.netflix.local')
assert.equal(fieldValue('updateURL'), `${pkg.homepage}/releases/latest/download/${pkg.name}.meta.js`)
assert.equal(fieldValue('downloadURL'), `${pkg.homepage}/releases/latest/download/${pkg.name}.user.js`)
assert.deepEqual([...meta.matchAll(/^\/\/ @match\s+(.+)$/gm)].map(match => match[1]), ['https://www.netflix.com/*'])

const legacy = 'netflix-bilingual-subtitles'
const oldMeta = (await readFile(new URL(`${legacy}.meta.js`, dist), 'utf8')).trim()
const oldScript = await readFile(new URL(`${legacy}.user.js`, dist), 'utf8')
assert(oldScript.startsWith(oldMeta))
assert.equal(fieldValue('name', oldMeta), 'Netflix Bilingual Subtitles')
assert.equal(fieldValue('name:en', oldMeta), fieldValue('name'))
assert.equal(fieldValue('description'), pkg.description)
for (const locale of ['ja', 'zh-CN', 'zh-TW']) {
  const description = fieldValue(`description:${locale}`)
  assert.ok(description?.includes('Netflix') && description.length <= 500)
  assert.notEqual(description, fieldValue(`name:${locale}`))
  assert.equal(fieldValue(`name:${locale}`, oldMeta), fieldValue(`name:${locale}`))
  assert.equal(fieldValue(`description:${locale}`, oldMeta), description)
}
for (const field of ['namespace', 'description', 'version']) {
  assert.equal(fieldValue(field, oldMeta), fieldValue(field))
}
assert.equal(fieldValue('updateURL', oldMeta), `${pkg.homepage}/releases/latest/download/${legacy}.meta.js`)
assert.equal(fieldValue('downloadURL', oldMeta), `${pkg.homepage}/releases/latest/download/${legacy}.user.js`)
assert.equal(oldScript.slice(oldMeta.length) === script.slice(meta.length), true, 'Release channels must run the same code')

const browser = await chromium.launch(process.env.CHROME_PATH
  ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' })
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })
page.setDefaultTimeout(6000)
const errors = []
const translations = []
const files = []
page.on('pageerror', error => errors.push(error.message))
await page.route('**/*', async route => {
  const request = route.request()
  const url = new URL(request.url())
  if (request.isNavigationRequest() && url.hostname === 'www.netflix.com') {
    return route.fulfill({ contentType: 'text/html', body: `<!doctype html>
      <style>body{margin:0;background:#142331}.watch-video{height:90vh;width:100%}video{width:100%;height:85%}
      .buttons{display:flex;align-items:center}button[data-uia]{width:44px;height:44px}</style>
      <div data-uia="watch-video" class="watch-video"><video></video><div class="player-timedtext"></div>
        <div data-uia="controls-standard"><div data-uia="timeline"></div><div class="buttons">
          <div><button data-uia="control-audio-subtitle">音频</button></div>
          <div><button data-uia="control-speed">倍速</button></div>
        </div></div>
      </div>` })
  }
  if (url.hostname === 'fixture.nflxvideo.net') {
    files.push(url.pathname)
    const lines = {
      '/en': ['First sample', 'After seeking'], '/zh-Hans': ['第一句', '拖动之后'],
      '/ja': ['日本語の例', '次の文'], '/ja-cc': ['音声の説明', '次の音声'], '/fr': ['Exemple', 'Après le saut'],
      '/2-ja': ['第二話', '続き'], '/2-zh-Hans': ['第二集', '接下来'],
    }[url.pathname]
    // Fail the first French request and its automatic retry, then allow a manual retry.
    const headers = { 'access-control-allow-origin': '*' }
    if (!lines || (url.pathname === '/fr' && files.filter(file => file === '/fr').length <= 2)) {
      return route.fulfill({ status: 503, headers })
    }
    return route.fulfill({ headers, contentType: 'text/vtt',
      body: `WEBVTT\n\n00:00:01.000 --> 00:00:03.000\n${lines[0]}\n\n00:00:12.000 --> 00:00:14.000\n${lines[1]}\n` })
  }
  if (url.hostname === 'translate.example.org') {
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type' }
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    const texts = request.postDataJSON()?.texts
    translations.push(texts)
    return route.fulfill({ headers, json: { translations: texts.map(() => '译文示例') } })
  }
  return route.abort()
})
await page.addInitScript(() => {
  window.GM_getValue = key => JSON.parse(sessionStorage.getItem(key) ?? 'null')
  window.GM_setValue = (key, value) => sessionStorage.setItem(key, JSON.stringify(value))
  window.commands = new Map()
  window.switches = []
  window.playerClicks = 0
  window.GM_registerMenuCommand = (key, fn) => { commands.set(key, fn); return key }
  window.GM_unregisterMenuCommand = key => commands.delete(key)
  if (location.search === '?fallback') {
    delete window.GM_registerMenuCommand
    Element.prototype.attachShadow = () => { throw new Error('Shadow DOM unavailable') }
    return
  }
  const languages = ['en', 'zh-Hans', 'zh-Hant', 'ko', 'en-cc', 'ko-cc', 'ja', 'ja-cc', 'fr', 'th', 'th-cc', 'es',
    'es-cc', 'id', 'id-cc', 'tr', 'da', 'hu', 'es-ES', 'hr', 'he', 'el', 'pl', 'fi', 'ar', 'ru', 'nb', 'uk',
    'ms', 'cs', 'nl', 'fil', 'vi', 'it', 'sv', 'pt-BR', 'pt', 'de', 'ro']
  const tracks = languages.map(name => ({ bcp47: name.replace(/-cc$/, ''), trackId: `opaque-${name}`,
    trackType: name.endsWith('-cc') ? 'ASSISTIVE' : 'PRIMARY' }))
  let episode = 1
  const send = (list, movieId = episode) => JSON.parse(JSON.stringify({ result: { movieId, textTracks: list.map(t => ({
    language: t.bcp47, id: t.trackId, trackType: t.trackType, isForcedNarrative: t.isForcedNarrative,
    downloadables: { webvtt: { urls: [`https://fixture.nflxvideo.net/${movieId === 1 ? '' : `${movieId}-`}${t.trackId.slice(7)}`] } },
  })) } }))
  let native = tracks[1]
  const player = {
    getMovieId: () => episode,
    getTimedTextTrackList: () => episode === 2 ? tracks.filter(t => t.trackId !== 'opaque-ja-cc') : tracks,
    getTimedTextTrack: () => native,
    setTimedTextTrack: track => {
      native = track
      switches.push(track.trackId.slice(7))
      const movie = episode
      if (['ja', 'fr'].includes(track.bcp47)) setTimeout(() => send([track], movie), 100)
    },
  }
  window.nextSubtitleEpisode = id => {
    send(tracks.slice(0, 6), id)
    history.pushState(null, '', `/watch/${id}`)
    window.dispatchEvent(new PopStateEvent('popstate'))
    // Only the URL and partial manifest arrive initially. No DOM events follow session readiness.
    setTimeout(() => { episode = id }, 300)
  }
  window.switchNative = name => player.setTimedTextTrack(tracks[languages.indexOf(name)])
  const videoPlayer = { getAllPlayerSessionIds: () => ['active'], getVideoPlayerBySessionId: () => player }
  window.netflix = { appContext: { state: { playerApp: { getAPI: () => ({ videoPlayer }) } } } }
  document.addEventListener('DOMContentLoaded', () => {
    document.querySelector('.watch-video').addEventListener('click', () => window.playerClicks++)
    const forced = tracks.slice(-18).map(track => ({ ...track, trackId: `${track.trackId}-forced`, isForcedNarrative: true }))
    send([...tracks.slice(0, 6), ...forced, { ...tracks[0], trackId: 'opaque-unlisted-copy' }])
  })
})
await page.addInitScript({ content: script })
const button = name => page.getByRole('button', { name, exact: true })
const field = name => page.getByLabel(name, { exact: true })
const role = (type, name) => page.getByRole(type, { name, exact: true })
const panel = role('dialog', '双语字幕设置')
const launch = button('打开双语字幕设置')
const open = async () => { await launch.click(); await panel.waitFor() }
const menu = (name = '打开双语字幕设置') => page.evaluate(key => commands.get(key)(), name)
const reset = async () => { await button('高级').click(); await button('恢复默认设置').click(); await button('字幕').click() }
const lines = page.locator('.nbs-overlay .nbs-overlay__line')
const preview = page.locator('.nbs-preview .nbs-overlay__line')
const expectText = async texts => {
  await page.waitForFunction(expected => {
    const host = document.getElementById('nbs-app-root')
    const lines = (host?.shadowRoot ?? host)?.querySelectorAll('.nbs-overlay .nbs-overlay__line')
    return lines?.length === expected.length && expected.every((text, i) => text === lines[i].textContent)
  }, texts)
}
const seek = time => page.locator('video').evaluate((video, t) => {
  video.currentTime = t
  video.dispatchEvent(new Event('seeked'))
}, time)
const importFile = text => field('导入原文字幕').setInputFiles({
  name: 'sample.srt', mimeType: 'text/plain', buffer: Buffer.from(`1\n00:00:00,000 --> 00:00:06,000\n${text}\n`),
})
const linePaint = group => group.evaluateAll(nodes => nodes.map(node => {
  const css = getComputedStyle(node)
  return [css.backgroundColor, css.borderWidth, css.boxShadow]
}))
const checkThemes = async () => {
  await button('外观').click()
  await button('跟随系统').click()
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    const accents = new Set()
    for (const name of ['经典红', '海洋蓝', '翡翠绿', '暮光紫', '琥珀橙']) {
      await button(name).click()
      assert.equal(await button(name).getAttribute('aria-pressed'), 'true')
      const [background, accent] = await panel.evaluate(e => [getComputedStyle(e).backgroundColor,
        getComputedStyle(e.querySelector('nav button[aria-current]')).color])
      assert.equal(background, colorScheme === 'light' ? 'rgb(255, 255, 255)' : 'rgb(25, 26, 32)')
      accents.add(accent)
    }
    assert.equal(accents.size, 5)
  }
  await button('浅色').click()
  await button('暮光紫').click()
  assert.equal(await panel.evaluate(e => getComputedStyle(e).colorScheme), 'light')
  assert.equal(await page.locator('body').evaluate(e => getComputedStyle(e).backgroundColor), 'rgb(20, 35, 49)')
}

try {
  await page.goto('https://www.netflix.com/browse')
  await page.locator('.nbs-app-root').waitFor({ state: 'attached' })
  assert.deepEqual(await page.evaluate(() => [...commands.keys()]), ['打开双语字幕设置', '启用／禁用双语字幕'])
  await page.keyboard.press('Alt+b')
  assert.equal(await panel.count(), 0)
  await menu()
  await menu()
  await panel.waitFor()
  assert.equal(await panel.count(), 1)
  assert.equal(await panel.locator('.nbs-brand').innerText(), 'FlixCue')
  assert.equal(await launch.count(), 0)
  assert(await button('样式').evaluate(e => e.matches(':focus')))
  await field('背景不透明度').fill('0')
  await field('字号').fill('31')
  await button('字幕').click()
  assert(await panel.getByText(/播放影片后可选择/).isVisible())
  assert.equal(await panel.locator('select, input[type=file]').count(), 0)
  await button('翻译').click()
  assert.equal(await button('生成或刷新翻译').count(), 0)
  await checkThemes()
  await page.setViewportSize({ width: 360, height: 680 })
  for (const tab of ['字幕', '样式', '同步', '翻译', '播放', '外观', '高级']) {
    await button(tab).click()
    assert(await panel.evaluate(e => [e, e.querySelector('nav'), e.querySelector('.nbs-panel-body')].every(el => el.scrollWidth <= el.clientWidth)))
  }
  await page.keyboard.press('Escape')
  await panel.waitFor({ state: 'detached' })
  await page.setViewportSize({ width: 1280, height: 800 })
  assert.deepEqual(files, [])
  assert.deepEqual(translations, [])
  assert.deepEqual(await page.evaluate(() => switches), [])

  await page.goto('https://www.netflix.com/watch/1')
  await seek(1.5)
  const first = ['First sample', '第一句']
  await expectText(first)
  assert.equal(await page.locator('.player-timedtext').evaluate(e => getComputedStyle(e).opacity), '0')
  await page.keyboard.press('Alt+s')
  await expectText([])
  assert.equal(await page.locator('.player-timedtext').evaluate(e => getComputedStyle(e).opacity), '1')
  await menu('启用／禁用双语字幕')
  await expectText(first)
  assert.equal(await lines.first().evaluate(e => getComputedStyle(e).fontSize), '31px')
  await open()
  assert.equal(await panel.getAttribute('data-theme'), 'purple')
  assert.equal(await panel.getAttribute('data-mode'), 'light')
  assert.equal(await page.evaluate(() => playerClicks), 0)
  assert(await button('字幕').evaluate(e => e.matches(':focus')))
  await page.keyboard.press('Shift+Tab')
  assert(await panel.evaluate(e => e.matches(':focus-within')))
  await page.keyboard.press('Tab')
  assert(await button('字幕').evaluate(e => e.matches(':focus')))
  await page.mouse.click(5, 5)
  assert(await launch.evaluate(e => e.matches(':focus')))
  await page.locator('[data-uia="controls-standard"]').evaluate(el => {
    window.controls = el.cloneNode(true)
    window.controls.querySelector('[data-nbs-control]').remove()
    el.remove()
  })
  await launch.waitFor({ state: 'detached' })
  await page.evaluate(() => document.querySelector('.watch-video').append(window.controls))
  await launch.waitFor()
  assert.equal(await launch.count(), 1)
  assert(await page.locator('[data-nbs-control]').evaluate(e => {
    const button = e.shadowRoot.querySelector('.nbs-player-button')
    const badge = e.shadowRoot.querySelector('.nbs-quality-button')
    return button.offsetWidth === 44 && button.offsetHeight === 44 && badge.offsetLeft < button.offsetLeft &&
      !!e.nextElementSibling.querySelector('[data-uia="control-audio-subtitle"]')
  }))
  assert.equal(await page.locator('.nbs-quality-button').innerText(), '检测中')
  await page.locator('.nbs-quality-button').click()
  assert(await role('menuitemradio', '优先最高可用画质').isDisabled())
  await page.keyboard.press('Escape')
  await open()
  await menu()
  for (const slot of ['原文', '译文']) {
    const select = field(`${slot}字幕轨道`)
    const options = select.locator('optgroup[label="普通字幕与 CC"] option')
    assert.equal(await options.count(), 39)
    assert.equal(await options.evaluateAll(items => new Set(items.map(t => t.value)).size), 39)
    assert.equal(await options.filter({ hasText: '待播放器提供' }).count(), 0)
    assert.equal(await select.locator('optgroup[label^="仅强制字幕"] option').count(), 18)
  }
  assert.deepEqual([...files].sort(), ['/en', '/zh-Hans'])
  const requests = []
  for (const [id, variant, initial, later] of [
    ['ja:full', 'ja', '日本語の例', '次の文'], ['ja:cc', 'ja-cc', '音声の説明', '次の音声'], ['fr:full', 'fr', 'Exemple', 'Après le saut'],
  ]) {
    if (id === 'ja:full') await field('原文字幕轨道').selectOption('netflix:th:full')
    await field('原文字幕轨道').selectOption(`netflix:${id}`)
    assert.equal(await button('通过 Netflix 加载').count(), 0)
    await role('region', '原文设置').getByRole('progressbar').waitFor()
    if (variant === 'fr') {
      await role('region', '原文设置').getByText(/正在重试下载/).waitFor()
      await role('region', '原文设置').getByText(/已取得文件地址/).waitFor()
      await expectText(['第一句'])
      await button('重新加载字幕').click()
    }
    await expectText([initial, '第一句'])
    requests.push(variant, 'zh-Hans')
    assert.deepEqual(await page.evaluate(() => switches), requests)
    await seek(12.5)
    await expectText([later, '拖动之后'])
    await seek(1.5)
  }
  await field('原文字幕轨道').selectOption('netflix:en:full')
  await expectText(first)
  assert.deepEqual(files.slice(2), ['/ja', '/ja-cc', '/fr', '/fr', '/fr'])
  await field('原文字幕轨道').selectOption('netflix:ja:cc')
  await expectText(['音声の説明', '第一句'])
  assert.match(await role('region', '原文设置').innerText(), /2 句 · 缓存/)
  const beforeEpisode = files.length
  await page.evaluate(() => nextSubtitleEpisode(2))
  await panel.waitFor({ state: 'detached' })
  await expectText(['第二話', '第二集'])
  assert.deepEqual(files.slice(beforeEpisode).sort(), ['/2-ja', '/2-zh-Hans'])
  await open()
  assert.match(await role('region', '原文设置').innerText(), /已保留原偏好/)
  await page.evaluate(() => nextSubtitleEpisode(1))
  await expectText(['音声の説明', '第一句'])
  await page.waitForFunction(() => location.pathname.endsWith('/1') &&
    netflix.appContext.state.playerApp.getAPI().videoPlayer.getVideoPlayerBySessionId().getMovieId() === 1)
  await open()
  assert.equal(await field('原文字幕轨道').inputValue(), 'netflix:ja:cc')
  assert.equal(files.length, beforeEpisode + 2)
  assert.deepEqual(await page.evaluate(() => switches), [...requests, 'ja', 'zh-Hans'])
  await field('原文字幕轨道').selectOption('netflix:th:full')
  await page.waitForFunction(() => switches.at(-1) === 'th')
  const enabled = role('switch', '启用双语字幕')
  await enabled.uncheck()
  await expectText([])
  await page.waitForFunction(() => switches.at(-1) === 'zh-Hans')
  assert.equal(await panel.getByRole('progressbar').count(), 0)
  assert.equal(await button('重新加载字幕').count(), 0)
  assert.equal(files.length, beforeEpisode + 2)
  await enabled.check()
  await page.waitForFunction(() => switches.at(-1) === 'th')
  await page.evaluate(() => switchNative('ko'))
  await panel.getByText(/已保留你的选择/).waitFor()
  await expectText(['第一句'])
  await field('原文字幕轨道').selectOption('netflix:en:full')
  await expectText(first)
  assert.equal(await page.evaluate(() => switches.at(-1)), 'ko')
  await button('高级').click()
  await button('清理字幕缓存').click()
  assert(await button('清理字幕缓存').isDisabled())
  await expectText(first)
  await button('字幕').click()
  await field('原文字幕轨道').selectOption('netflix:ja:full')
  await expectText(['日本語の例', '第一句'])
  assert.equal(files.at(-1), '/ja')
  await field('原文字幕轨道').selectOption('netflix:en:full')
  await expectText(first)
  assert.equal(files.at(-1), '/en')
  assert.equal(await page.evaluate(() => switches.at(-1)), 'ko')
  assert.deepEqual(await page.evaluate(() => Object.keys(sessionStorage)), ['nbs.settings.v1'])
  await button('样式').click()
  for (const enabled of [true, false]) {
    await role('switch', '高亮当前句').setChecked(enabled)
    for (const [value, color] of [['0', 'rgba(0, 0, 0, 0)'], ['0.5', 'rgba(0, 0, 0, 0.5)'], ['1', 'rgb(0, 0, 0)']]) {
      await field('背景不透明度').fill(value)
      for (const group of [lines, preview]) assert.deepEqual(await linePaint(group), Array(2).fill([color, '0px', 'none']))
    }
  }
  await button('同步').click()
  await field('译文偏移（毫秒）').fill('800')
  await expectText(['First sample'])
  await seek(2)
  await expectText(first)
  await page.locator('.watch-video').evaluate(e => e.requestFullscreen())
  await page.waitForFunction(() => document.fullscreenElement?.contains(document.getElementById('nbs-app-root')))
  await expectText(first)
  assert(await panel.isVisible())
  assert.equal(await launch.count(), 1)
  await page.evaluate(() => document.exitFullscreen())
  await page.waitForFunction(() => document.getElementById('nbs-app-root')?.parentElement === document.body)
  await page.reload()
  await open()
  await button('同步').click()
  assert.equal(await field('译文偏移（毫秒）').inputValue(), '800')
  await reset()
  assert.equal(await panel.getAttribute('data-theme'), 'red')
  assert.equal(await panel.getAttribute('data-mode'), 'dark')
  await seek(2)
  await expectText(first)
  await field('译文来源').selectOption('translation')
  await button('配置翻译服务').click()
  await field('接口地址').fill('https://translate.example.org/test')
  await button('返回字幕来源').click()
  const translate = button('生成或刷新翻译')
  await translate.click()
  await expectText(['First sample', '译文示例'])
  const loadedBeforeToggle = files.length
  await enabled.uncheck()
  await expectText([])
  await enabled.check()
  await expectText(['First sample', '译文示例'])
  assert.equal(files.length, loadedBeforeToggle)
  assert.deepEqual(translations, [['First sample', 'After seeking']])
  await field('译文来源').selectOption('netflix')
  await field('原文来源').selectOption('local')
  await importFile('Local sample')
  await expectText(['Local sample', '第一句'])
  await field('译文来源').selectOption('translation')
  await translate.click()
  await expectText(['Local sample', '译文示例'])
  await translate.click()
  await importFile('Replacement')
  await expectText(['Replacement'])
  assert.deepEqual(translations, [['First sample', 'After seeking'], ['Local sample']])
  await page.evaluate(() => {
    history.pushState(null, '', '/watch/2')
    document.querySelector('video').replaceWith(document.createElement('video'))
  })
  await expectText([])
  await open()
  assert.match(await role('region', '原文设置').innerText(), /请导入文件/)
  await reset()
  await page.goto('https://www.netflix.com/watch/3?fallback')
  await open()
  await button('关闭设置').click()
  await page.keyboard.press('Alt+b')
  await panel.waitFor()
  await page.keyboard.press('Escape')
  await page.locator('.player-timedtext').evaluate(e => { e.textContent = 'Visible caption' })
  await expectText(['Visible caption'])
  await page.locator('.player-timedtext').evaluate(e => { e.textContent = '' })
  await expectText([])
  await page.evaluate(() => {
    history.pushState(null, '', '/browse')
    document.querySelector('video').remove()
  })
  await launch.waitFor({ state: 'detached' })
  await runPlaybackChecks(page)
  assert.deepEqual(errors, [])
  console.log(`Chrome ${browser.version()} passed userscript integration checks`)
} catch (error) {
  console.error({ files, translations, lines: await lines.allTextContents(), summary: await page.locator('.nbs-summary').allTextContents(),
    notices: await page.locator('.nbs-status__text').allTextContents() })
  throw error
} finally {
  if (errors.length) console.error(errors)
  await browser.close()
}
