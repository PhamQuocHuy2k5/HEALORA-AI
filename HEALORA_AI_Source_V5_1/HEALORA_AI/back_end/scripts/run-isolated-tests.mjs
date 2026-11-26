import 'dotenv/config'
import mongoose from 'mongoose'
import { randomBytes } from 'node:crypto'
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const allowed = new Set(['verify-auth-v62.mjs', 'verify-local-integration.js', 'verify-v65.mjs', 'verify-v65-browser.mjs'])
const script = process.argv[2]
if (!allowed.has(script)) throw new Error('Unrecognized isolated test suite.')
const uri = new URL(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/healora')
if (!['localhost', '127.0.0.1', '[::1]'].includes(uri.hostname) || uri.protocol !== 'mongodb:') throw new Error('Tests require a local MongoDB server.')
const database = `healora_test_${randomBytes(10).toString('hex')}`
uri.pathname = '/' + database
const mongoUri = uri.toString()
let child, ownsFixtureDatabase = false
try {
  await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 8000 })
  if ((await mongoose.connection.db.listCollections().toArray()).length) throw new Error('Refusing to reuse a nonempty test database.')
  ownsFixtureDatabase = true
  await mongoose.disconnect()
  const socket = createServer()
  await new Promise((ok, bad) => { socket.once('error', bad); socket.listen(0, '127.0.0.1', ok) })
  const port = socket.address().port
  await new Promise(ok => socket.close(ok))
  console.log('Using a newly created, isolated local test database; application data is untouched.')
  child = spawn(process.execPath, [resolve(root, 'scripts', script), ...(script === 'verify-local-integration.js' ? ['--start-server'] : [])],
    { cwd: root, env: { ...process.env, AI_PROVIDER: 'ollama', RAG_PROVIDER: 'local', NODE_ENV: 'test', COOKIE_SECURE: 'false', JWT_SECRET: randomBytes(48).toString('hex'), OTP_SECRET: randomBytes(48).toString('hex'), MEMORY_ENCRYPTION_KEY: randomBytes(48).toString('hex'),
      GOOGLE_CLIENT_ID: '', FACEBOOK_APP_ID: '', FACEBOOK_APP_SECRET: '', TURNSTILE_SITE_KEY: '', TURNSTILE_SECRET_KEY: '', SMTP_HOST: '', SMTP_USER: '', SMTP_PASS: '', SMTP_FROM: '', PAYPAL_CLIENT_ID: '', PAYPAL_CLIENT_SECRET: '',
      MONGODB_URI: mongoUri, INTEGRATION_API_URL: `http://127.0.0.1:${port}` }, windowsHide: true, stdio: 'inherit' })
  const code = await new Promise((ok, bad) => { child.once('error', bad); child.once('exit', ok) })
  process.exitCode = code ?? 1
} catch {
  process.exitCode = 1
  console.error('Isolated suite failed to start or complete; no credentials are printed.')
} finally {
  child?.kill()
  await mongoose.disconnect()
  // Only this cryptographically named, freshly created fixture database may be
  // dropped. Never accept the application's configured database as a target.
  const safeTarget = /^healora_test_[a-f0-9]{20}$/.test(database) && new URL(mongoUri).pathname === '/' + database
  if (!safeTarget) { process.exitCode = 1; console.error('Unsafe cleanup target refused.') }
  else if (ownsFixtureDatabase) {
    try {
      await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 8000 })
      await mongoose.connection.dropDatabase()
      console.log('Removed only the isolated test database.')
    } catch { process.exitCode = 1; console.error('Isolated fixture cleanup failed; application database was not targeted.') }
    finally { await mongoose.disconnect() }
  }
}
