import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import monkey from 'vite-plugin-monkey'
import { version as vueVersion } from 'vue'
import { author, description, homepage, name, version } from './package.json'

const scriptName = 'FlixCue'
const download = `${homepage}/releases/latest/download/${name}`
const icon = readFileSync(new URL('./docs/images/flixcue.svg', import.meta.url), 'base64')
const vueLicense = readFileSync(new URL('LICENSE', import.meta.resolve('vue/package.json')), 'utf8').trim()
// A network dependency at document-start can delay the bridge past the first track list.
const vueNotice = `/* Vue runtime ${vueVersion} · https://github.com/vuejs/core/tree/v${vueVersion}
Bundled for synchronous startup at document-start.
${vueLicense}
*/`

export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  plugins: [
    vue(),
    monkey({
      entry: 'src/main.ts',
      userscript: {
        // The legacy package keeps its original @name and uses these localized display names.
        name: {
          '': scriptName,
          ja: scriptName,
          'zh-CN': scriptName,
          'zh-TW': scriptName,
        },
        namespace: 'nbs.netflix.local',
        icon: `data:image/svg+xml;base64,${icon}`,
        license: `Copyright ${author}`,
        version,
        description: {
          '': description,
          ja: 'Netflixで2言語の字幕を同時に表示できます。Netflixの字幕と手元の字幕ファイルを組み合わせたり、翻訳サービスを指定したりできます。再生中の解像度の確認、画質の切り替え、再生開始時の音量設定にも対応しています。',
          'zh-CN': '在 Netflix 同时显示两种语言的字幕，支持原生字幕、本地文件和自选翻译服务。查看实时分辨率，切换可用画质，设置开播音量。',
          'zh-TW': '在 Netflix 同時顯示兩種語言的字幕，支援原生字幕、本機檔案和自選翻譯服務。查看即時解析度，切換可用畫質，設定開始播放時的音量。',
        },
        updateURL: `${download}.meta.js`,
        downloadURL: `${download}.user.js`,
        match: ['https://www.netflix.com/*'],
        'run-at': 'document-start',
        grant: ['GM_getValue', 'GM_setValue', 'GM_registerMenuCommand', 'GM_unregisterMenuCommand', 'unsafeWindow'],
        noframes: true,
      },
      format: {
        generate: ({ userscript, mode }) => mode === 'build'
          ? `${userscript}\n\n${vueNotice}`
          : userscript,
      },
      build: {
        fileName: `${name}.user.js`,
        metaFileName: true,
      },
    }),
  ],
  build: {
    target: 'es2022',
    minify: false,
    cssMinify: false,
  },
})
