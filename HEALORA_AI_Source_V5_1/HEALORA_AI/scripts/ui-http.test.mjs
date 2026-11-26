import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { createHash } from 'node:crypto'
import { preview, createServer } from 'vite'
import { createServer as createSocketServer } from 'node:net'

let built, dev, html, origin, devOrigin
async function freePort() { const socket = createSocketServer(); await new Promise(ok => socket.listen(0, '127.0.0.1', ok)); const port = socket.address().port; await new Promise(ok => socket.close(ok)); return port }
const request = (url) => fetch(url, { signal: AbortSignal.timeout(8000) })
before(async () => {
  const previewPort = await freePort(), devPort = await freePort()
  origin = `http://127.0.0.1:${previewPort}`; devOrigin = `http://127.0.0.1:${devPort}`
  built = await preview({ preview: { host: '127.0.0.1', port: previewPort, strictPort: true, open: false } })
  dev = await createServer({ server: { host: '127.0.0.1', port: devPort, strictPort: true, open: false } })
  await dev.listen()
  html = await (await request(origin)).text()
})
after(async () => {
  await dev?.close()
  if (built) await new Promise(resolve => built.httpServer.close(resolve))
})

test('production entry serves the HEALORA application', () => assert.ok(html.includes('HEALORA AI') && html.includes('type="module"')))
test('approved favicon and app icon are served', async () => {
  for (const file of ['favicon.ico', 'healora-icon-192.png']) {
    const response = await request(`${origin}/assets/brand/v64/${file}`)
    assert.equal(response.status, 200)
    assert.ok((await response.arrayBuffer()).byteLength > 1000)
  }
})
for (const route of ['/chat', '/admin']) test(`production ${route} entry loads`, async () => {
  const response = await request(origin + route)
  assert.equal(response.status, 200)
  assert.ok((await response.text()).includes('type="module"'))
})
test('built JavaScript and CSS assets are available', async () => {
  const files = [...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)].map(match => match[1])
  assert.ok(files.length >= 2)
  for (const file of files) { const response = await request(origin + file); assert.equal(response.status, 200); assert.ok((await response.text()).length > 100) }
})
test('published brand images and email attachment exactly match the approved assets', () => {
  const sha = bytes => createHash('sha256').update(bytes).digest('hex')
  const assets = resolve('public/assets/brand/v64')
  for (const name of readdirSync(assets)) assert.equal(sha(readFileSync(join(assets, name))), sha(readFileSync(join('HEALORA_AI_Brand_V64_Approved', name))))
  assert.equal(sha(readFileSync('back_end/src/assets/brand/healora-logo-horizontal.png')), sha(readFileSync(join(assets, 'healora-logo-horizontal.png'))))
})
test('development and preview deny reference packages and private project directories', async () => {
  for (const base of [origin, devOrigin]) {
    for (const path of ['/HEALORA_AI_Brand_V64_Approved/README.txt', '/HEALORA_Visual_Redesign_Patch_V1/src/App.css',
      '/backups/source-manifest.json', '/back_end/src/server.js', '/.cache/npm/_logs/test.log',
      '/HEALORA%5FAI_Brand_V64_Approved/healora-logo-original.png', '/@fs/C:/test/back_end/src/server.js']) {
      const response = await request(base + path)
      assert.equal(response.status, 403, path)
      assert.equal(await response.text(), 'Resource is not public.')
    }
  }
})
test('build contains only the selected official brand assets, with no reference package or old favicon', () => {
  const names = []
  const walk = directory => { for (const entry of readdirSync(directory, { withFileTypes: true })) { const file = join(directory, entry.name); if (entry.isDirectory()) walk(file); else names.push(file) } }
  walk('dist')
  assert.ok(!names.some(name => /HEALORA_AI_Brand_V64_Approved|HEALORA_Visual_Redesign_Patch_V1|favicon\.svg|healora-logo-original/.test(name)))
  assert.ok(names.some(name => name.endsWith('healora-logo-horizontal.png')))
})
