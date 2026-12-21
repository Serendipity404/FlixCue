import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import monkey from 'vite-plugin-monkey'
import { description, homepage, name, version } from './package.json'

const download = `${homepage}/releases/latest/download/${name}`
const vueLicense = readFileSync(new URL('LICENSE', import.meta.resolve('vue/package.json')), 'utf8').trim()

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
        // Keep the original name and namespace so local installations keep their settings.
        name: 'Netflix Bilingual Subtitles',
        namespace: 'nbs.netflix.local',
        version,
        description: {
          '': description,
          'zh-CN': '在 Netflix 同时显示两条字幕，支持原生轨道、本地文件和可选的翻译服务。',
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
          ? `${userscript}\n\n/* Vue runtime\n${vueLicense}\n*/`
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
  },
})
