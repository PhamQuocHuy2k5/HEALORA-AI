import { spawn, execFile } from 'node:child_process'
import { createServer } from 'node:net'
import { readFile, mkdir, writeFile, access, open } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createRequire } from 'node:module'
import { promisify } from 'node:util'
import { createHash, randomUUID } from 'node:crypto'
import { probeOllama } from './local-preflight-core.mjs'
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..'), backend = resolve(root, 'back_end')
const requireBackend = createRequire(resolve(backend, 'package.json'))
const dotenv = requireBackend('dotenv'), mongoose = requireBackend('mongoose')
const cache = resolve(root, '.cache/launcher'), checkOnly = process.argv.includes('--check-only')
const childrenStartedHere = new Set()
const pause = ms => new Promise(ok => setTimeout(ok, ms))
export async function bindable(port) { const server = createServer(); return new Promise(ok => { server.once('error', () => ok(false)); server.listen(port, '127.0.0.1', () => server.close(() => ok(true))) }) }
async function config(path) { try { return dotenv.parse(await readFile(path)) } catch { return {} } }
async function response(url) { try { return await fetch(url, { signal: AbortSignal.timeout(3000) }) } catch { return null } }
async function instance(port) { const result = await response(`http://127.0.0.1:${port}/api/monitoring/instance`); if (!result?.ok) return null; try { const value = await result.json(); return value.projectId === createHash('sha256').update(root.toLowerCase()).digest('hex') && value.version === '6.5-dev' ? value : null } catch { return null } }
async function isReady(port) { if (!await instance(port)) return false; const result = await response(`http://127.0.0.1:${port}/api/monitoring/ready`); return Boolean(result?.ok && (await result.json()).status === 'ready') }
async function start(command, args, options) { const child = spawn(command, args, { detached: true, windowsHide: true, stdio: 'ignore', ...options }); await new Promise((ok, bad) => { child.once('spawn', ok); child.once('error', bad) }); child.unref(); childrenStartedHere.add(child.pid); return child.pid }
async function waitFor(predicate, timeout = 45000) { const start = Date.now(); while (Date.now() - start < timeout) { if (await predicate()) return; await pause(500) } throw new Error('Dich vu chua san sang sau thoi gian cho. Kiem tra cau hinh va dich vu cuc bo.') }
async function main() {
  const settings = { ...await config(resolve(root, '.env')), ...await config(resolve(backend, '.env')), ...process.env }
  await access(resolve(root, 'node_modules/vite/bin/vite.js')); await access(resolve(backend, 'node_modules/express/package.json'))
  if (!settings.JWT_SECRET || settings.JWT_SECRET.length < 32 || /PLACEHOLDER|change.?me/i.test(settings.JWT_SECRET)) throw new Error('Can JWT_SECRET rieng tu, ngau nhien, it nhat 32 ky tu trong back_end/.env.')
  const mongo = new URL(settings.MONGODB_URI || 'mongodb://127.0.0.1:27017/healora')
  if (!['localhost', '127.0.0.1', '[::1]'].includes(mongo.hostname) || mongo.protocol !== 'mongodb:') throw new Error('Launcher chi ho tro MongoDB cuc bo; khong tu ket noi dich vu tra phi.')
  try { await mongoose.connect(mongo.toString(), { serverSelectionTimeoutMS: 5000 }); await mongoose.connection.db.command({ ping: 1 }); console.log('[PASS] MongoDB ping/authentication') }
  catch { throw new Error('MongoDB chua san sang. Khoi dong dich vu MongoDB da cai dat; launcher khong tao hoac reset database.') }
  finally { await mongoose.disconnect() }
  const models = { baseUrl: settings.OLLAMA_URL || 'http://127.0.0.1:11434', chatModel: settings.OLLAMA_CHAT_MODEL || 'qwen2.5:3b', embeddingModel: settings.OLLAMA_EMBED_MODEL || 'nomic-embed-text' }
  let ollama = await probeOllama(models)
  if (!ollama.ok && !checkOnly && !(await response(models.baseUrl + '/api/tags'))) {
    try { await start('ollama', ['serve'], {}); await waitFor(async () => (await probeOllama(models)).ok, 15000); ollama = await probeOllama(models) } catch { /* Surface the actionable error below. */ }
  }
  if (!ollama.ok) throw new Error('Ollama hoac model chua san sang. Mo Ollama va cai qwen2.5:3b, nomic-embed-text. Khong tu tai model.')
  console.log('[PASS] Ollama and configured chat/embedding models')
  if (checkOnly) { console.log('[PASS] Local dependencies verified. No process started and no data changed.'); return }
  await mkdir(cache, { recursive: true })
  // File creation is exclusive: simultaneous double clicks cannot start two stacks.
  let lock
  try { lock = await open(resolve(cache, 'starting.lock'), 'wx') }
  catch { const age = await readFile(resolve(cache, 'starting.lock'), 'utf8').catch(() => ''); const pid = Number(age); try { process.kill(pid, 0); throw new Error('HEALORA dang duoc khoi dong trong mot cua so khac.') } catch(error) { if (error.code !== 'ESRCH') throw error }; const { unlink } = await import('node:fs/promises'); await unlink(resolve(cache, 'starting.lock')); lock = await open(resolve(cache, 'starting.lock'), 'wx') }
  await lock.writeFile(String(process.pid))
  try {
    const statePath = resolve(cache, 'processes.json')
    let previous = {}; try { previous = JSON.parse(await readFile(statePath, 'utf8')) } catch {}
    let apiPort, backendPid = null
    const candidates = [...new Set([previous.apiPort, Number(settings.PORT) || 4000, 4012, 4013, 4014].filter(Number.isInteger))]
    // A developer watch process can briefly release its port during reload.
    // Give the recorded instance time to return before starting another server.
    if (previous.apiPort && previous.instanceId && !await instance(previous.apiPort)) {
      try { await waitFor(async () => Boolean(await instance(previous.apiPort)), 5000) } catch { /* It is not returning; normal free-port checks follow. */ }
    }
    for (const port of candidates) { if (await instance(port)) { apiPort = port; break } }
    if (!apiPort) { for (const port of candidates) if (await bindable(port)) { apiPort = port; break } }
    if (!apiPort) throw new Error('Khong co cong Backend kha dung trong danh sach 4000/4012-4014.')
    const running = await instance(apiPort)
    const runningOrigin = running ? new URL(running.clientOrigin) : null
    if (runningOrigin && (runningOrigin.protocol !== 'http:' || !['localhost', '127.0.0.1'].includes(runningOrigin.hostname))) throw new Error('Backend co origin ngoai moi truong cuc bo. Khong tu thay doi cau hinh.')
    let webPort = runningOrigin ? Number(runningOrigin.port) || 80 : previous.webPort || 5173, frontendPid = null
    let origin = runningOrigin?.origin || `http://127.0.0.1:${webPort}`
    let html = await response(origin)
    let reuse = Boolean(html?.ok && (await html.text()).includes('HEALORA AI'))
    if (reuse) { const proxied = await response(origin + '/api/monitoring/instance'); const identity = proxied?.ok ? await proxied.json().catch(() => ({})) : {}; reuse = Boolean(running?.instanceId && identity.instanceId === running.instanceId) }
    if (!reuse && !await bindable(webPort)) { if (running) throw new Error('Cong Frontend cua Backend dang chay bi chiem boi tien trinh khac hoac proxy sai. Khong tu tat tien trinh.'); webPort = undefined; for (const port of [5174, 5175, 5176]) if (await bindable(port)) { webPort = port; break } }
    if (!webPort) throw new Error('Khong co cong Frontend kha dung.')
    origin = runningOrigin?.origin || `http://127.0.0.1:${webPort}`
    const launchId = randomUUID()
    if (!running) backendPid = await start(process.execPath, ['src/server.js'], { cwd: backend, env: { ...settings, HOST: '127.0.0.1', PORT: String(apiPort), CLIENT_ORIGIN: origin, HEALORA_LAUNCH_ID: launchId, AI_PROVIDER: 'ollama', RAG_PROVIDER: 'local' } })
    await waitFor(async () => { const actual = await instance(apiPort); return Boolean(actual && (!backendPid || actual.instanceId === launchId) && await isReady(apiPort)) })
    if (!reuse) frontendPid = await start(process.execPath, [resolve(root, 'node_modules/vite/bin/vite.js'), '--host', '127.0.0.1', '--port', String(webPort), '--strictPort'], { cwd: root, env: { ...settings, BACKEND_URL: `http://127.0.0.1:${apiPort}` } })
    await waitFor(async () => (await response(origin))?.ok)
    const actual = await instance(apiPort)
    await writeFile(statePath, JSON.stringify({ apiPort, webPort, instanceId: actual.instanceId,
      backendPid: backendPid || (previous.instanceId === actual.instanceId ? previous.backendPid : null),
      frontendPid: frontendPid || null, at: new Date() }))
    console.log('[PASS] Readiness: HTTP 200'); console.log('HEALORA AI: ' + origin)
    childrenStartedHere.clear()
    if (!process.argv.includes('--no-browser')) await promisify(execFile)('rundll32.exe', ['url.dll,FileProtocolHandler', origin], { windowsHide: true })
  } finally { await lock.close(); const { unlink } = await import('node:fs/promises'); await unlink(resolve(cache, 'starting.lock')).catch(() => {}) }
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main().catch(error => { for (const pid of childrenStartedHere) { try { process.kill(pid) } catch {} }; console.error('[FAIL] ' + error.message); process.exitCode = 1 })
