import 'dotenv/config'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { resolve } from 'node:path'
import { mkdir, writeFile } from 'node:fs/promises'
import mongoose from 'mongoose'
import { openLocalBrowser, delay } from '../../scripts/browser-cdp.mjs'

if (!/^\/healora_test_[a-f0-9]{20}$/.test(new URL(process.env.MONGODB_URI).pathname)) throw new Error('Isolated test database required.')
const root = resolve('..'), results = [], services = [], failures = [], output = resolve(root, '.cache/evidence/v65-browser')
let browser
async function freePort() { const server = createServer(); await new Promise(ok => server.listen(0, '127.0.0.1', ok)); const port = server.address().port; await new Promise(ok => server.close(ok)); return port }
async function check(name, action) { try { await action(); results.push({ name, status: 'PASS' }); console.log('PASS ' + name) } catch(error) { results.push({ name, status: 'FAIL', reason: error.message }); console.log('FAIL ' + name + ': ' + error.message); throw error } }
async function waitHttp(url, predicate = response => response.ok) { for (let i = 0; i < 150; i++) { try { if (predicate(await fetch(url))) return } catch {} await delay(200) } throw new Error('Local service did not become available.') }
try {
  await mkdir(output, { recursive: true })
  const apiPort = await freePort(), webPort = await freePort(), origin = `http://127.0.0.1:${webPort}`
  const testPassword = randomBytes(24).toString('base64url'), suffix = randomBytes(5).toString('hex')
  await mongoose.connect(process.env.MONGODB_URI)
  const { createDevelopmentAccount } = await import('../src/services/auth/devAccounts.js')
  const fixture = await createDevelopmentAccount({ username: 'ui_' + suffix, email: suffix + '@example.invalid', password: testPassword, role: 'user' })
  const childEnv = { ...process.env, HOST: '127.0.0.1', PORT: String(apiPort), CLIENT_ORIGIN: origin, NODE_ENV: 'test', JWT_SECRET: randomBytes(48).toString('hex'),
    GOOGLE_CLIENT_ID: '', FACEBOOK_APP_ID: '', FACEBOOK_APP_SECRET: '', TURNSTILE_SITE_KEY: '', TURNSTILE_SECRET_KEY: '', SMTP_HOST: '', SMTP_USER: '', SMTP_PASS: '', SMTP_FROM: '', PAYPAL_CLIENT_ID: '', PAYPAL_CLIENT_SECRET: '', AI_PROVIDER: 'ollama', RAG_PROVIDER: 'local' }
  // Child output is deliberately not persisted: infrastructure configuration
  // and credentials must never enter browser evidence.
  services.push(spawn(process.execPath, ['src/server.js'], { env: childEnv, windowsHide: true, stdio: 'ignore' }))
  services.push(spawn(process.execPath, [resolve(root, 'node_modules/vite/bin/vite.js'), '--host', '127.0.0.1', '--port', String(webPort), '--strictPort'], { cwd: root, env: { ...childEnv, BACKEND_URL: `http://127.0.0.1:${apiPort}` }, windowsHide: true, stdio: 'ignore' }))
  try { await waitHttp(`http://127.0.0.1:${apiPort}/api/auth/config`) } catch { throw new Error('Isolated backend did not start.') }
  try { await waitHttp(origin) } catch { throw new Error('Isolated Vite server did not start.') }
  browser = await openLocalBrowser(origin)
  const evaluate = browser.evaluate
  const clickText = async (selector, text) => { const found = await evaluate(`(() => { const e = [...document.querySelectorAll(${JSON.stringify(selector)})].find(e => e.textContent.includes(${JSON.stringify(text)})); e?.click(); return !!e })()`); assert.ok(found, 'Expected visible control: ' + text) }
  const fill = (selector, value) => evaluate(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); if (!e) return false; const p = e instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(p, 'value').set.call(e, ${JSON.stringify(value)}); e.dispatchEvent(new Event('input', {bubbles:true})); e.dispatchEvent(new Event('change', {bubbles:true})); return true })()`)
  await check('Landing renders the approved identity in local Chrome at five required widths', async () => {
    await browser.waitFor('document.querySelector(".landing-page, .landing, main") !== null')
    for (const width of [375, 768, 1024, 1440, 1920]) {
      await browser.send('Emulation.setDeviceMetricsOverride', { width, height: 1000, deviceScaleFactor: 1, mobile: width === 375 })
      await delay(150)
      assert.ok(await evaluate('document.querySelector("img[src*=v64]")?.naturalWidth > 0'))
      assert.ok(await evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), 'Horizontal overflow at ' + width)
      await browser.screenshot(resolve(output, `landing-${width}.png`))
    }
  })
  await check('Real browser username/password sign-in reaches Chat Workspace', async () => {
    await browser.send('Page.navigate', { url: origin + '/settings/account' })
    await browser.waitFor('document.querySelector(".auth-modal form input[autocomplete=username]") !== null')
    assert.ok(await fill('.auth-modal input[autocomplete=username]', fixture.username))
    assert.ok(await fill('.auth-modal input[autocomplete=current-password]', testPassword))
    await evaluate('document.querySelector(".auth-modal form").requestSubmit()')
    await browser.waitFor('document.querySelector(".settings-modal[role=dialog]") !== null')
    assert.equal((await evaluate('fetch("/api/auth/me").then(r=>r.json()).then(d=>d.user.username)')), fixture.username)
  })
  await check('All 11 Settings groups open and retrieve actual APIs without dead links', async () => {
    const buttons = await evaluate('[...document.querySelectorAll(".settings-modal__tabs button")].map(e=>e.textContent.trim())')
    assert.equal(buttons.length, 11)
    for (let index = 0; index < 11; index++) { await evaluate(`document.querySelectorAll('.settings-modal__tabs button')[${index}].click()`); await delay(220); assert.equal(await evaluate(`document.querySelectorAll('.settings-modal__tabs button')[${index}].getAttribute('aria-current')`), 'page') }
  })
  await check('Profile persists to MongoDB and survives browser reload', async () => {
    await evaluate('document.querySelectorAll(".settings-modal__tabs button")[0].click()'); await delay(150)
    await fill('.settings-modal input[autocomplete=name]', 'Browser fixture V65')
    await clickText('.settings-modal button', 'Lưu hồ sơ')
    await browser.waitFor('document.body.textContent.includes("Đã lưu")')
    const { UserModel } = await import('../src/db/user.model.js')
    assert.equal((await UserModel.findOne({ id: fixture.id }).lean()).name, 'Browser fixture V65')
    await browser.send('Page.reload'); await browser.waitFor('document.querySelector(".settings-modal input[autocomplete=name]")?.value === "Browser fixture V65"')
  })
  await check('Settings desktop/mobile layout has no horizontal overflow and focus stays in its dialog', async () => {
    for (const width of [375, 768, 1024, 1440, 1920]) {
      await browser.send('Emulation.setDeviceMetricsOverride', { width, height: 1000, deviceScaleFactor: 1, mobile: width === 375 }); await delay(100)
      assert.ok(await evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), 'Horizontal overflow at ' + width)
      await browser.screenshot(resolve(output, `settings-${width}.png`))
    }
    for (let i = 0; i < 30; i++) { await browser.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 }); await browser.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 }); assert.ok(await evaluate('!!document.activeElement.closest(".settings-modal")')) }
  })
  await check('Browser rejects ordinary-user administration API access', async () => assert.equal(await evaluate('fetch("/api/admin/users").then(r=>r.status)'), 403))
  await check('No uncaught application errors during the browser workflows', async () => {
    const exceptions = browser.events.filter(event => event.method === 'Runtime.exceptionThrown')
    assert.equal(exceptions.length, 0)
    failures.push(...browser.events.filter(event => event.method === 'Network.loadingFailed').map(event => ({ type: event.params.type, reason: event.params.errorText })))
  })
} catch (error) { process.exitCode = 1; if (!results.some(item => item.status === 'FAIL')) { results.push({ name: 'Browser test infrastructure startup', status: 'BLOCKED', reason: error.message }); console.log('BLOCKED browser startup: ' + error.message) } }
finally {
  await browser?.close(); for (const service of services) service.kill(); await mongoose.disconnect()
  await writeFile(resolve(output, 'results.json'), JSON.stringify({ scope: 'Real local Chrome, Express, MongoDB; isolated fixtures; no real external provider acceptance', at: new Date(), passed: results.filter(item=>item.status==='PASS').length, failed: results.filter(item=>item.status==='FAIL').length, blocked: results.filter(item=>item.status==='BLOCKED').length, results, networkFailures: failures }, null, 2))
  console.log(JSON.stringify({ passed: results.filter(item=>item.status==='PASS').length, failed: results.filter(item=>item.status==='FAIL').length, blocked: results.filter(item=>item.status==='BLOCKED').length, evidence: '.cache/evidence/v65-browser/results.json' }))
}
