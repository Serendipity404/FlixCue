import assert from 'node:assert/strict'

// Start with a pre-playback settings record and a homepage preview. The video
// is deliberately reused across navigations, including before the API catches up.
function installPlayer() {
  const video = document.querySelector('video')
  const api = window.netflix.appContext.state.playerApp.getAPI().videoPlayer
  const player = api.getVideoPlayerBySessionId('active')
  let id = 1
  const sizes = [[3840, 2160], [2560, 1440], [1920, 1080], [1280, 720], [854, 480]]
  const streams = sizes.map(([width, height], i) => ({ width, height, bitrate: 500 - 100 * i, contentProfile: 'test' }))
  const original = [{ profile: 'test', ranges: [{ min: 100, max: 500 }] }]
  const filter = { bitrateFiltersByViewable: { 1: original, 2: original }, defaultBitrateFilters: original }
  const counters = { volume: [], restart: 0, restore: [] }
  const ase = {
    videoStreamFilter: filter,
    setVideoBitrateRanges(ranges, key) { filter.defaultBitrateFilters = filter.bitrateFiltersByViewable[key] = ranges },
  }
  const playback = {
    ase, currentSegment: { movieId: id }, playbackStreamManager: { updateASE() {} },
    createFilteredVideoStreamListInternal: () => ({ filteredStreamList: id === 1 ? streams : streams.slice(2) }),
    createVideoBitrateRanges: () => original,
    setVideoBitrateRangesForViewable(key) { counters.restore.push(key); ase.setVideoBitrateRanges(original, key) },
    restartStreaming() { counters.restart++ },
  }
  Object.assign(player, {
    getMovieId: () => id, getElement: () => video, getInternalPlayer: () => ({ playback }),
    getVideoSize: () => ({ width: 3840, height: 2160 }),
    setVolume: value => { counters.volume.push(value); video.volume = value; video.muted = false },
    setMuted: value => { video.muted = value },
  })
  video.muted = true
  video.volume = 0.42
  Object.defineProperty(video, 'readyState', { value: 4 })
  const resize = (width, height) => {
    Object.defineProperties(video, { videoWidth: { value: width, configurable: true }, videoHeight: { value: height, configurable: true } })
    video.dispatchEvent(new Event('resize'))
  }
  resize(3840, 2160)
  window.fixture = {
    counters, video, resize,
    clean: () => Object.values(filter.bitrateFiltersByViewable).every(item => item === original) &&
      filter.defaultBitrateFilters === original && !playback.playbackStreamManager.createFilteredVideoStreamListOverride,
    changeEpisode(key) { id = playback.currentSegment.movieId = key; resize(1920, 1080) },
    navigate(path) { history.pushState(null, '', path); window.dispatchEvent(new PopStateEvent('popstate')) },
  }
}

export async function runPlaybackChecks(page) {
  const button = name => page.getByRole('button', { name, exact: true })
  const field = name => page.getByLabel(name, { exact: true })
  const item = name => page.getByRole('menuitemradio', { name })
  const open = async () => {
    await page.evaluate(() => window.commands.get('打开双语字幕设置')())
    await button('播放').click()
  }
  const close = () => button('关闭设置').click()
  const controls = page.locator('.nbs-quality-button')
  const corner = page.locator('.nbs-quality-corner')
  const menu = page.getByRole('menu', { name: '选择播放画质' })
  const settings = page.locator('.nbs-playback')
  const counters = () => page.evaluate(() => fixture.counters)
  const clean = () => page.evaluate(() => fixture.clean())
  const active = locator => locator.evaluate(e => e.matches(':focus'))
  const fits = el => el.evaluate(e => {
    const r = e.getBoundingClientRect()
    return e.clientWidth >= e.scrollWidth && r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight
  })
  // Seed the new document after the preceding page's pending settings flush.
  await page.addInitScript(() => sessionStorage.setItem('nbs.settings.v1', JSON.stringify({ version: 1,
    settings: { enabled: false, appearance: { theme: 'green', mode: 'light' } } })))
  await page.goto('https://www.netflix.com/browse')
  await page.waitForFunction(() => window.commands?.size === 2)
  await page.evaluate(installPlayer)
  await open()
  assert.equal(await settings.locator('.nbs-now').count(), 0)
  assert.equal(await field('默认画质').inputValue(), 'highest')
  assert.equal(await field('画质标签位置').inputValue(), 'controls')
  assert(await field('默认音量').isDisabled())
  await field('启用默认音量').check()
  await field('默认音量').fill('0')
  await field('默认画质').selectOption('1920x1080')
  await close()
  assert.deepEqual(await counters(), { volume: [], restart: 0, restore: [] })
  assert.equal(await controls.count(), 0)
  await page.evaluate(() => fixture.navigate('/watch/1'))
  await controls.waitFor()
  assert.equal(await controls.innerText(), '4K')
  assert.deepEqual(await counters(), { volume: [0], restart: 1, restore: [] })
  assert(await page.evaluate(() => fixture.video.muted && fixture.video.volume === 0))
  await controls.press('ArrowDown')
  assert(await active(item(/1080p/)))
  assert.equal(await menu.getAttribute('data-mode'), 'light')
  assert.equal(await menu.getAttribute('data-theme'), 'green')
  assert.match(await menu.innerText(), /正在切换至 1080p/)
  await page.evaluate(() => fixture.resize(1920, 1080))
  assert.equal(await controls.innerText(), '1080p')
  assert.match(await menu.innerText(), /当前已达到 1080p/)
  await page.keyboard.press('ArrowDown')
  assert(await active(item(/720p/)))
  await page.keyboard.press('Enter')
  assert(await active(controls))
  await page.evaluate(() => { fixture.resize(1280, 720); fixture.video.volume = 0.23 })
  await open()
  assert.match(await settings.innerText(), /720p/)
  assert.match(await settings.innerText(), /已静音/)
  assert.equal(await field('默认画质').inputValue(), '1280x720')
  assert.equal(await field('默认画质').locator('option').count(), 7)
  await field('默认音量').fill('100')
  await field('画质标签位置').selectOption('corner')
  await close()
  assert.equal(await controls.count(), 0)
  assert.equal(await corner.innerText(), '720p')
  await page.locator('.watch-video').evaluate(e => e.requestFullscreen())
  await page.waitForFunction(() => document.fullscreenElement?.contains(document.getElementById('nbs-app-root')))
  await corner.click()
  assert(await fits(menu))
  await page.keyboard.press('Escape')
  assert(await active(corner))
  await page.evaluate(() => document.exitFullscreen())
  await page.setViewportSize({ width: 360, height: 620 })
  await corner.click()
  assert(await fits(menu))
  await page.mouse.click(3, 3)
  assert(await active(corner))
  await corner.click()
  await item(/480p/).click()
  await page.evaluate(() => fixture.resize(854, 480))
  assert.equal(await corner.innerText(), '480p')
  await corner.click()
  await item('Netflix 自动').click()
  assert(await clean())
  assert.equal((await counters()).restart, 3)
  await open()
  assert(await fits(page.locator('.nbs-panel-body')))
  await field('画质标签位置').selectOption('hidden')
  await field('默认画质').selectOption('2560x1440')
  await close()
  assert.equal(await page.locator('.nbs-quality-button, .nbs-quality-corner').count(), 0)
  assert.equal(await button('打开双语字幕设置').count(), 1)
  await page.evaluate(() => fixture.resize(2560, 1440))
  assert.equal(await page.evaluate(() => fixture.video.volume), 0.23)
  assert.deepEqual((await counters()).volume, [0])
  await page.setViewportSize({ width: 1280, height: 800 })
  await open()
  await field('画质标签位置').selectOption('controls')
  await close()
  assert.equal(await controls.innerText(), '2K')
  await page.evaluate(() => fixture.navigate('/watch/2'))
  await controls.filter({ hasText: '检测中' }).waitFor()
  await page.evaluate(() => fixture.video.dispatchEvent(new Event('loadedmetadata')))
  assert.equal(await controls.innerText(), '检测中')
  assert(await clean())
  assert.deepEqual((await counters()).volume, [0])
  await page.evaluate(() => fixture.changeEpisode(2))
  assert.deepEqual((await counters()).volume, [0, 1])
  assert(await page.evaluate(() => fixture.video.muted && fixture.video.volume === 1))
  assert.equal(await controls.innerText(), '1080p')
  await controls.click()
  assert.match(await menu.innerText(), /本集缺少指定档位/)
  await page.keyboard.press('Escape')
  await open()
  assert.equal(await field('默认画质').inputValue(), '2560x1440')
  await close()
  await page.waitForFunction(() => JSON.parse(sessionStorage.getItem('nbs.settings.v1')).settings.playback?.volumePercent === 100)
  assert.equal(await page.evaluate(() => JSON.parse(sessionStorage.getItem('nbs.settings.v1')).settings.playback.quality), '2560x1440')
  await page.evaluate(() => fixture.navigate('/browse'))
  await controls.waitFor({ state: 'detached' })
  assert(await clean())
  assert.equal(await page.evaluate(() => window.playerClicks), 0)
}
