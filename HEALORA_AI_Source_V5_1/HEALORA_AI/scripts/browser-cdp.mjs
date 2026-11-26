// Local Chromium automation, with an isolated temporary profile and no browser
// extensions, external accounts, or changes to the user's browser profile.
import { spawn } from 'node:child_process'
import { mkdtemp, readFile, rm, access, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
export const delay = ms => new Promise(resolve => setTimeout(resolve, ms))
export async function openLocalBrowser(url) {
  const candidates = [process.env.HEALORA_CHROMIUM, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].filter(Boolean)
  let executable
  for (const path of candidates) { try { await access(path); executable = path; break } catch {} }
  if (!executable) throw new Error('No local Chromium browser found.')
  const profile = await mkdtemp(join(tmpdir(), 'healora-e2e-'))
  const child = spawn(executable, ['--headless=new', '--remote-debugging-port=0', '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--user-data-dir=' + profile, 'about:blank'], { windowsHide: true, stdio: 'ignore' })
  let port, socket, nextId = 0
  const pending = new Map(), events = [], listeners = new Set()
  async function close() { socket?.close(); child.kill(); await delay(700); if (profile.startsWith(join(tmpdir(), 'healora-e2e-'))) { try { await rm(profile, { recursive: true, force: true }) } catch {} } }
  try {
    for (let i = 0; i < 60; i++) { try { port = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]; break } catch {} await delay(200) }
    if (!port) throw new Error('Chromium did not expose a local DevTools endpoint.')
    const version = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json()
    const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()
    socket = new WebSocket(version.webSocketDebuggerUrl)
    await new Promise((ok, bad) => { socket.addEventListener('open', ok, { once: true }); socket.addEventListener('error', bad, { once: true }) })
    socket.addEventListener('message', message => { const event = JSON.parse(message.data); if (event.id) { const handler = pending.get(event.id); pending.delete(event.id); if (event.error) handler?.reject(new Error(event.error.message)); else handler?.resolve(event.result) } else { events.push(event); for (const listener of listeners) listener(event) } })
    let sessionId
    const send = (method, params = {}) => new Promise((resolve, reject) => { const id = ++nextId; pending.set(id, { resolve, reject }); socket.send(JSON.stringify({ id, method, params, ...(sessionId && !method.startsWith('Target.') && !method.startsWith('Browser.') ? { sessionId } : {}) })); setTimeout(() => { if (pending.delete(id)) reject(new Error('Browser command timed out: ' + method)) }, 15000).unref() })
    sessionId = (await send('Target.attachToTarget', { targetId: targets.find(target => target.type === 'page').id, flatten: true })).sessionId
    const evaluate = async expression => { const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true }); if (result.exceptionDetails) throw new Error('Browser evaluation failed: ' + result.exceptionDetails.text); return result.result.value }
    const waitFor = async (expression, timeout = 10000) => { const start = Date.now(); while (Date.now() - start < timeout) { if (await evaluate(expression)) return; await delay(100) } throw new Error('Browser condition timed out: ' + expression.slice(0, 160)) }
    await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable'); await send('Log.enable')
    await send('Page.navigate', { url }); await waitFor('document.readyState === "complete"')
    return { send, evaluate, waitFor, events, listeners, close, screenshot: async path => { const image = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false }); await writeFile(path, Buffer.from(image.data, 'base64')) } }
  } catch (error) { await close(); throw error }
}
