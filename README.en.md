# <img src="./docs/images/flixcue.svg" width="34" alt=""> FlixCue – Dual Subtitles and Playback Controls for Netflix

[简体中文](./README.md) · **English** · [日本語](./README.ja.md)

**[Install from Greasy Fork](https://greasyfork.org/en/scripts/612262-flixcue-dual-subtitles-and-playback-controls-for-netflix)** · **[Install from GitHub](https://github.com/Serendipity404/FlixCue/releases/latest/download/flixcue.user.js)** · [Upgrade](#upgrading-from-netflix-bilingual-subtitles) · [Releases](https://github.com/Serendipity404/FlixCue/releases) · [Report an issue](https://github.com/Serendipity404/FlixCue/issues)

FlixCue displays two subtitle tracks in the Netflix player on Chrome and Edge. For example, you can watch a Japanese drama with Japanese captions above English subtitles. **If Netflix offers both text tracks, you can start without a translation service or API key.**

The settings panel is in Simplified Chinese. This guide pairs the labels you see on screen with their English meanings.

- [Choose subtitle sources](#subtitle-sources) to combine Netflix tracks, local files and an optional translation service.
- [Load a language](#how-tracks-load) and keep your preferences across episodes.
- [Adjust appearance and timing](#appearance-and-timing) with a live preview, separate offsets and five themes.
- [Control playback](#volume-and-video-quality) to check the current resolution, choose video quality and set a starting volume.

[![Dark settings panel showing a preview with two highlighted lines and a transparent background](./docs/images/subtitle-style.png)](./docs/images/subtitle-style.png)

## Install and start watching

1. Install [Tampermonkey](https://www.tampermonkey.net/). Open `chrome://extensions/` or `edge://extensions/`, go to Tampermonkey’s **Details**, enable **Allow user scripts** and grant access to `www.netflix.com`.
2. Install FlixCue from either [Greasy Fork](https://greasyfork.org/en/scripts/612262-flixcue-dual-subtitles-and-playback-controls-for-netflix) or [GitHub](https://github.com/Serendipity404/FlixCue/releases/latest/download/flixcue.user.js). Confirm the installation in your userscript manager. If you have the previous script, [check the upgrade instructions first](#upgrading-from-netflix-bilingual-subtitles).
3. Reload any open Netflix tabs and play a title. Press **`Alt+B`** or move the pointer and click **双语字幕** (dual subtitles) below the progress bar, next to Netflix’s audio and subtitles button. The icon appears with the player controls.
4. In **字幕** (subtitles), find **原文** (original, top) and **译文** (translation, bottom). For each, set **来源** (source) to **Netflix 字幕轨道** and choose a language under **字幕轨道** (track). For Japanese with English below it, look for `ja` and `en`. Each card shows loading progress or the number of cues, meaning timed entries.
5. Close the panel with `Esc`. Press `Alt+S` to toggle dual subtitles. By default, FlixCue keeps Netflix’s volume and prefers the highest available resolution. For adaptive playback, go to **播放 → 默认画质 → Netflix 自动**.

**On the Netflix home page**, open your userscript manager’s toolbar menu. Under FlixCue choose **打开双语字幕设置** (open settings) or **启用／禁用双语字幕** (toggle dual subtitles). The panel opens on **样式** with sample text. Start a title to select tracks, import files or generate translations.

**If the browser downloads a file**, open the userscript manager’s dashboard, create a script and replace the template with the full contents of the `.user.js` file. Save it. The `.meta.js` file is for update checks only. GitHub installations get updates from [GitHub Releases](https://github.com/Serendipity404/FlixCue/releases/latest), and Greasy Fork installations get them from Greasy Fork. Your manager controls how often it checks.

### Upgrading from Netflix Bilingual Subtitles

The project became **FlixCue** in v0.4.0. The current and legacy packages run the same code. **Keep only one copy enabled** to avoid duplicate subtitles and conflicting playback settings.

- Try **Check for updates** on the existing entry first. The old repository redirects to FlixCue. The legacy package retains the original script identity and storage keys.
- If the old installation has no update URL, use the [legacy upgrade package](https://github.com/Serendipity404/FlixCue/releases/latest/download/netflix-bilingual-subtitles.user.js). Confirm that your manager offers to update the existing entry. It may still show the old name.
- Installing FlixCue separately or changing to Greasy Fork may create another entry. Disable the previous entry and check your settings. Separate entries do not share settings, API keys or translation caches automatically.

## Volume and video quality

Press `Alt+B` during playback and open **播放** (playback), or set your preferences from the home page menu. Playback controls keep working when you turn dual subtitles off.

[![Playback panel showing 4K video at 65% volume with a starting volume of 35% for the next title](./docs/images/playback.png)](./docs/images/playback.png)

### Starting volume

Turn on **启用默认音量** and set **默认音量** between 0% and 100%. If you choose 35%, FlixCue applies it once when the next title or episode is ready. It preserves mute and leaves the current session’s volume alone. You can adjust Netflix’s volume slider at any time. Your adjustment survives pauses, seeking, fullscreen and player changes within the episode. Turn the option off to let Netflix handle the starting volume.

### Read and change the resolution

The label to the left of the dual subtitles button shows the **current video resolution**. In **画质标签位置**, choose **随控制栏显示** (with the controls), **左上角常驻** (always in the top left) or **关闭** (hidden). You can still check and change quality in **播放** when the label is hidden.

Click the label to see the exact dimensions, saved preference and switching status. With the label focused, press `↓` to open the menu. Use the arrow keys, `Home` or `End` to move, `Enter` to select and `Esc` to close. Clicking outside also closes the menu. Selecting a quality saves **默认画质** (default quality) and immediately attempts the switch.

| Choice | What to expect |
| --- | --- |
| 优先最高可用画质 (highest available, default) | FlixCue requests the highest resolution Netflix permits for this episode. This may increase data use and buffering. |
| Netflix 自动 (automatic) | Netflix adapts video quality to your connection. |
| A specific resolution | The player lists the sizes available for this episode. If the next episode lacks your choice, FlixCue tries the largest size with no more pixels than requested. If none qualifies, Netflix handles that episode automatically. Your preference stays saved. |

[View the quick menu](./docs/images/quality-menu.png). A 4K label usually means 3840 × 2160. FlixCue uses 2K for 2560 × 1440. Other common options include 1080p, 720p, 540p and 480p. Widescreen titles can have different dimensions. Check the exact pixels in the menu. FlixCue reads the video’s dimensions first and uses the player’s report if needed. Browser zoom and window size do not determine the label.

The player may need a few seconds to finish buffered video. A paused title stays paused. FlixCue tries to return to automatic quality if a switch fails, buffering lasts about 12 seconds, or the target remains unavailable after about 20 seconds of playback. Paused time does not count. After a fallback, you can pick another size or switch to automatic.

Availability depends on the title, plan, device, browser, network and profile. FlixCue only uses options the player offers. See Netflix’s guides to [video quality](https://help.netflix.com/en/node/13444) and [data usage](https://help.netflix.com/en/node/87). The [Netflix playback settings](https://www.netflix.com/settings/playback) link opens your profile on Netflix. Changes there can affect other devices.

## How tracks load

Since v0.3.1, you can select both tracks and close the panel. Loading continues while you watch. Opening a list does not download every language.

1. **Choose a version.** Under **普通字幕与 CC**, try closed captions (CC) if the regular track has very few lines. CC often includes more dialogue, speaker names and sound descriptions. **仅强制字幕** (forced only) usually covers signs or selected dialogue. Image subtitles are unavailable.
2. **Watch the status.** Netflix may list a language before offering its file. FlixCue may switch Netflix’s own subtitle selection temporarily to request that file. If both tracks need this step, it requests them one at a time. The panel shows the queue, request, download and retries. `ja · 128 句` means 128 Japanese cues have loaded.
3. **Keep watching.** FlixCue tries to restore your previous Netflix subtitle selection. If you change it yourself or move to another episode, your new selection takes priority. Changing tracks or turning off dual subtitles cancels unnecessary requests. If one track fails, the other can still appear.
4. **Move to another episode.** FlixCue waits for the new track list. If your exact choice is missing, it tries a regular or CC track in the same language, then automatic matching. The panel identifies the substitute. Your preferred version returns when available.

If a download fails, FlixCue tries other available addresses and one final retry. Press `Alt+B` and click **重新加载字幕** (reload subtitles) to try again. Alternatively, select **跟随 Netflix 当前可见字幕** and choose a language in Netflix’s own menu. This follows the text currently on screen for one track. It has no full timeline for batch translation. You can still use a complete track or a local file for the other line.

**缓存** means FlixCue reused a parsed track. The current tab keeps up to 12 Netflix tracks in memory across language and episode changes. Large tracks may expire earlier. Reloading or closing the tab clears them. **高级 → 清理字幕缓存** clears the cache while keeping the active subtitles on screen.

## Subtitle sources

| Source | How to use it | Limits |
| --- | --- | --- |
| Netflix 字幕轨道 (Netflix tracks) | Available for both lines. Automatic matching prefers regular English, English CC and regional English for the original, then Simplified Chinese followed by other Chinese tracks for the translation. You can select any available language manually. | The title, region, profile and player determine which text tracks are available. Select forced tracks manually. |
| 本地字幕文件 (local file) | Choose **导入原文字幕** or **导入译文字幕** to import a file for either line. You can pair it with a Netflix track. | Use UTF-8, up to 5 MiB per file. SRT, WebVTT, TTML/DFXP and timed JSON are supported. FlixCue uses text and timing and applies its own styling. Files stay in page memory. Import again after a reload or episode change. |
| 翻译服务 (translation service) | Select a complete original track or import a file. Choose this source for **译文**, configure your endpoint and click **生成或刷新翻译** (generate or refresh). | Translation line only. Generate again for each episode. **停止翻译** stops further batches. The service may charge for requests already sent. |

In local JSON files, `start` and `end` are in seconds. This cue appears for 2.5 seconds.

```json
{
  "cues": [
    { "start": 1.5, "end": 4, "text": "Good morning." }
  ]
}
```

## Appearance and timing

| Default shortcut | Action |
| --- | --- |
| `Alt+B` | Open or close settings during playback. |
| `Alt+S` | Toggle dual subtitles during playback. |
| `Esc` | Close the settings panel or the quality menu. |

The navigation moves from the left to the top on narrow screens. Use `Tab` and `Shift+Tab` to move between controls. Click outside the panel or use the top-right close button to dismiss it. Settings save automatically for Netflix tabs using the same script.

| Panel label | What you can change |
| --- | --- |
| 字幕 · Subtitles | Select the original and translated tracks, import files and generate translations. |
| 样式 · Style | Swap the lines, set size (28 px by default), weight, colors, position, maximum width and opacity. Custom position is a percentage of player height. Set **背景不透明度** to 0% for a transparent background. Highlighting adds a text shadow without a box. |
| 同步 · Timing | Adjust each line by up to ±10 seconds. For subtitles half a second early, enter `500` ms. For subtitles half a second late, enter `-500`. Increasing drift usually calls for a file that matches the cut of the title. |
| 翻译 · Translation | Configure the optional service, languages, key, model and batch size. |
| 播放 · Playback | Set the starting volume, quality and resolution label position. |
| 外观 · Appearance | Choose red, blue, green, purple or orange and dark, light or system mode. The default is red in dark mode. These choices apply to the panel and quality menu. Subtitle colors stay independent. [Light mode preview](./docs/images/appearance.png) |
| 高级 · Advanced | Change shortcuts using combinations such as `Ctrl+Shift+KeyB`, manage caches, enable debugging or reset settings. |

In **同步**, **配对容差** defaults to 250 ms. When both offsets match, translation start and end times align with the nearest corresponding original times within that tolerance. Different offsets preserve your manual timing. Turn off **合并换行与多余空格** to keep line breaks from your file.

## Configure a translation service

External translation is off by default. **Clicking 生成或刷新翻译 sends uncached text from the entire original track to your service in batches.** This includes imported text. Check that you can share it and review the service’s retention and pricing policies first.

1. In **翻译**, enter the full endpoint in **接口地址**. Use HTTPS or a local service on `http://localhost`, `http://127.0.0.1` or `http://[::1]`. Supply the final address. FlixCue rejects redirects and URLs containing a username or password.
2. Check **原文语言** (source) and **目标语言** (target). The defaults are `en` and `zh-CN`. Enter a model and API key if needed. **每批句数** defaults to 20 entries per batch, adjustable from 1 to 100. Each batch times out after 30 seconds.
3. Return to **字幕 → 译文** and click **生成或刷新翻译**. The same endpoint, model and language pair can reuse translations for repeated lines. To force a fresh translation, first use **高级 → 清理翻译缓存**.

The service must accept `POST` with `Content-Type: application/json`. If set, the key goes in `Authorization: Bearer <API_KEY>`. FlixCue omits `model` when the field is empty. A typical request looks like this.

```json
{
  "sourceLanguage": "en",
  "targetLanguage": "zh-CN",
  "texts": ["Good morning.", "See you later."]
}
```

Return a successful HTTP status and one nonempty string per entry, in the original order.

```json
{
  "translations": ["早上好。", "回头见。"]
}
```

FlixCue uses the browser’s `fetch`. A cross-origin endpoint must allow `https://www.netflix.com`, accept `POST` and `OPTIONS` preflight requests and allow `Content-Type` plus `Authorization` when a key is present. The browser may ask for local network access. If your provider uses another format, adapt the request and response on your own server.

## Permissions and privacy

- FlixCue is an independent project unaffiliated with Netflix. You need a Netflix account with access to the title. FlixCue supplies neither video nor a subtitle library.
- It runs at `document-start` on `https://www.netflix.com/*`. `GM_registerMenuCommand` and `GM_unregisterMenuCommand` manage the toolbar menu. FlixCue uses `unsafeWindow` to read the player’s track list and wraps the page’s `JSON.parse` to identify subtitle files in data the player has parsed. It fetches selected tracks from Netflix domains. Track identifiers and file URLs stay in memory. Settings retain language and track preferences. FlixCue does not extract account cookies, media keys or DRM challenges.
- The userscript manager stores settings and up to 5,000 translations. **The key is visible while you type it. Both the key and cached translations are stored in plain text.** Avoid sharing backups or screenshots containing the key. Use a revocable key with spending limits or keep it on your own server. Keep keys out of the endpoint URL.
- Changing the endpoint clears the saved key. To remove it manually, click **修改或删除密钥**, clear the field and confirm. If a key leaks, revoke it with the provider too.
- Playback controls read the active player’s volume, mute state, dimensions and available video qualities. They apply your preferences without changing your account, CDN, audio track or media manifest. Saved preferences exclude video URLs and viewing history.
- **恢复默认设置** resets sources, appearance, playback, timing and translation settings, including the key. Clear the two caches separately with **清理字幕缓存** (Netflix tracks in this tab) and **清理翻译缓存** (saved translations).

## Troubleshooting

| Symptom | What to try |
| --- | --- |
| No dual subtitles button | Move the pointer to show the controls. Try `Alt+B` or the userscript menu while the player loads. Check the extension’s site access, **Allow user scripts** and the script’s enabled state, then reload. |
| No settings in the toolbar menu | Check that the active tab is on `www.netflix.com` and that your manager supports and allows menu commands. The playback button and shortcuts also work. |
| The volume did not change | The preset applies when you next open a title or change episodes. It preserves mute and ignores home page previews. Use Netflix’s volume control if the player interface is unavailable. |
| The label says 检测中 (detecting) or shows another size | Let the title play for a few seconds. Check the message at the bottom of the quality menu. Try **Netflix 自动** on an unstable connection. |
| 4K, 480p or another option is missing or disabled | The home page shows presets. The player lists the actual options for this title. If Netflix changes its player or another tool controls quality, manual selection may be disabled while the resolution remains visible. |
| Only one line appears | Choose two available tracks and check for forced subtitles. Languages may differ in timing and sentence breaks. Try a local file or translation service if a second track is missing. |
| Only a few languages appear | Wait for the player and reopen the panel. If its catalog is unavailable, FlixCue can list only discovered tracks and visible captions. Check the profile language and title availability in your region. |
| 待播放器提供 (waiting for the player) persists | Use v0.3.1 or later, keep one copy enabled and reload. Earlier versions require **通过 Netflix 加载**. |
| The player has not supplied a complete track | Confirm the video plays and click **重新加载字幕**. Waiting for the player and requesting a file address each have a limit of about 15 seconds. |
| A track has an address but the download fails | Check the connection and retry. Links can expire and formats can change. Try following visible subtitles or importing a file. |
| Duplicate or misplaced subtitles in fullscreen | Leave and re-enter player fullscreen. Check for other subtitle extensions. Turn off dual subtitles to restore Netflix captions. Page styles can affect the panel if Shadow DOM is unavailable. |
| A local file will not load | Check UTF-8 encoding, size, format and timestamps. TTML needs a start time and an end time or duration. Use text subtitles for image-based tracks. |
| Translation fails | Check the full original track, request format, CORS preflight, permissions, key, quota and response count. Try a smaller batch. |
| Settings disappear after a reload | Check manager storage permissions, private browsing and the save status in the panel. Local files must be selected again. |

If a Netflix update causes problems, turn on **高级 → 启用调试模式** and look for `[FlixCue]` player state and track counts in the console. When reporting issues, include browser and manager versions and steps to reproduce. Omit network logs, signed URLs, keys and subtitle text.

## Disable or uninstall

Press `Alt+S` to return to Netflix captions. To let Netflix manage playback too, turn off the starting volume, select **Netflix 自动** and hide the quality label. Before removal, you can clear saved translations and reset settings. Close Netflix tabs, then disable or remove **FlixCue** (possibly **Netflix Bilingual Subtitles** for legacy installs) in the manager dashboard. Choose whether to remove stored data if prompted. Reopen Netflix to clear page hooks and overlays.

## Development and testing

FlixCue uses Vue 3, TypeScript, Vite and `vite-plugin-monkey`. Use Node.js 24 LTS or 26 with npm. The installation package includes the Vue runtime and its MIT notice. A running development server is unnecessary after installation.

```sh
git clone https://github.com/Serendipity404/FlixCue.git
cd FlixCue
npm ci
npm run typecheck
npm test
npm run build
```

`npm run dev` starts the development server. `npm run build` produces unminified `dist/flixcue.user.js` and `dist/flixcue.meta.js` using the version in `package.json`. `postbuild` creates `netflix-bilingual-subtitles.user.js`, its `.meta.js` and `SHA256SUMS`. Run `sha256sum -c SHA256SUMS` in `dist/` to verify the four files. GitHub Releases include all five files. Greasy Fork uses `flixcue.user.js` and rewrites the update URLs.

For a local installation, run `python3 -m http.server 18746 --bind 127.0.0.1 --directory dist` from the project root, visit `http://127.0.0.1:18746/` and click the `.user.js` file. Stop the temporary server with `Ctrl+C`.

```sh
npm run test:browser
CHROME_PATH=/path/to/msedge npm run test:browser
```

The browser tests use `playwright-core` and local Chrome by default. Set `CHROME_PATH` to a Chrome or Edge executable to override it. Tests load the production script with intercepted requests, sample subtitles and a simulated player. They cover the home page menu, rebuilt controls, keyboard focus, narrow screens, five themes, subtitle selection and timing, local files, translation caching, episode changes, visible captions, volume and quality. They need no Netflix account. Installation in a real manager and live playback are checked separately.

### Verification history

These checks ran on December 21–23, 2026. Available languages and resolutions vary by title, region and player version. Screenshots use sample data and a simulated player.

| Version and environment | Results |
| --- | --- |
| 0.4.2 · FlixCue | All four languages now use FlixCue as the display name. Type checks, 81 unit tests and Chrome 155 integration checks passed. Only the names and version changed in both packages since v0.4.1. |
| 0.4.1 · FlixCue | Type checks, 81 unit tests and Chrome 155 integration checks passed. Both packages include Japanese titles and descriptions. The executable code matches v0.4.0 byte for byte. |
| 0.4.0 · FlixCue | Type checks, 81 unit tests and Chrome 155 integration checks passed. Verified English and both Chinese names, update URLs, legacy identity and identical runtime code. |
| 0.3.1 · Chrome 159 + Violentmonkey 2.50.0 | A live episode loaded 128 regular Japanese and 544 Traditional Chinese cues after refresh. Japanese CC loaded 815 cues. Returning to regular Japanese reused the cache and Netflix’s Simplified Chinese selection was restored. |
| 0.3.1 · Automated | Type checks, 81 unit tests and Chrome 155 integration checks passed, covering delayed catalogs, missing and restored CC, rapid changes, manual selection, retries and cache clearing. |
| 0.3.0 · Chrome 159 + Violentmonkey 2.50.0 | Confirmed 720p, 1080p, 2K, highest available (4K) and automatic playback. The video reached 1280 × 720, 1920 × 1080, 2560 × 1440 and 3840 × 2160 even while `getVideoSize()` reported 4K. That episode also offered 342p and 540p. Only simulated tests covered 480p. |
| 0.3.0 · Live episode change and fullscreen | Started at 31%, changed to 23% and muted. The next episode started at 31% muted with the previous quality limit cleared. The top-left label cleared the back button and the menu worked in fullscreen. |
| 0.3.0 · Automated | Type checks, 74 unit tests and Chrome 155 integration checks passed. |
| 0.2.0 · Chrome 159 + Violentmonkey 2.50.0 | The home page menu opened settings and toggled subtitles. Saved track choices and 0% background opacity survived. Both lists showed 39 regular or CC tracks across 33 language codes. Six initially had file addresses. On demand, Japanese, Japanese CC and French yielded 128, 815 and 510 cues. Netflix’s Simplified Chinese selection was restored. |
| 0.2.0 · Live playback and fullscreen | Verified play, pause, seeking, fullscreen, controls and focus. Japanese, Japanese CC and French each paired with Traditional Chinese. Highlighted lines had a transparent background and no border at 0%. |
| 0.2.0 · Automated | Type checks, 42 unit tests and Chrome 155 integration checks passed, including version, site scope and update URLs. |
| 0.1.1 · Chrome 159 + Violentmonkey 2.50.0, Netflix player `v6df86acd` | Verified English CC and Simplified Chinese, track changes, pause, seeking, 1.5× speed, fullscreen, episode changes, styling, saved settings, SRT, VTT and translation caching. Translation used sample text and a local test endpoint. |
| 0.1.1 · Chrome 155.0.8059.84 and Edge 159.0.4402.72 + Tampermonkey 5.5.1 | Installed the production build in separate test profiles. Verified injection, English and Chinese subtitles and offset persistence after reload on a simulated player without signing in. |
