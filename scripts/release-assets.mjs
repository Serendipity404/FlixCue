import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'

const dist = new URL('../dist/', import.meta.url)
const { name, homepage } = JSON.parse(await readFile(new URL('../package.json', dist), 'utf8'))
const legacy = 'netflix-bilingual-subtitles'
const assets = new Map()
const read = file => readFile(new URL(file, dist), 'utf8')
const meta = await read(`${name}.meta.js`)
const script = await read(`${name}.user.js`)
assert(script.startsWith(meta), 'Userscript and update metadata differ')

// Older managers identify installed scripts and their storage by @name + @namespace.
// Keep that identity and the original release filenames on the old update channel.
const base = `${homepage}/releases/latest/download/`
const oldMeta = meta.replace(/^(\/\/ @name +)(.+)$/m, '$1Netflix Bilingual Subtitles\n// @name:en  $2')
  .replaceAll(`${base}${name}.`, `${base}${legacy}.`)
assets.set(`${name}.meta.js`, meta)
assets.set(`${name}.user.js`, script)
assets.set(`${legacy}.meta.js`, oldMeta)
assets.set(`${legacy}.user.js`, oldMeta + script.slice(meta.length))

const checksums = []
for (const [file, content] of assets) {
  if (file.startsWith(legacy)) await writeFile(new URL(file, dist), content)
  checksums.push(`${createHash('sha256').update(content).digest('hex')}  ${file}`)
}
await writeFile(new URL('SHA256SUMS', dist), checksums.join('\n') + '\n')
