/** Dependency-free smoke checks for payment safety configuration. */
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { readFileSync } from 'node:fs'
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
// Load exact configuration logic without the optional dotenv package for this isolated test.
const envSource = readFileSync(new URL('../back_end/src/config/env.js', import.meta.url), 'utf8')
  .replace(/^import 'dotenv\/config'\s*$/m, '')
const moduleUrl = `data:text/javascript;base64,${Buffer.from(envSource).toString('base64')}`
const scenarios = [
  ['sandbox with no credentials is allowed', { NODE_ENV: 'production', PAYPAL_MODE: 'sandbox', PAYPAL_CLIENT_ID: '', PAYPAL_CLIENT_SECRET: '' }, false],
  ['live is blocked without explicit approval', { NODE_ENV: 'development', PAYPAL_MODE: 'live', ALLOW_REAL_PAYMENTS: '' }, true],
  ['invalid payment mode is rejected', { NODE_ENV: 'development', PAYPAL_MODE: 'surprise' }, true],
  ['live disallowed in development even with opt-in', { NODE_ENV: 'development', PAYPAL_MODE: 'live', ALLOW_REAL_PAYMENTS: 'true' }, true],
  ['live refuses missing credentials', { NODE_ENV: 'production', PAYPAL_MODE: 'live', ALLOW_REAL_PAYMENTS: 'true', PAYPAL_CLIENT_ID: '', PAYPAL_CLIENT_SECRET: '' }, true],
  ['live requires production, opt-in, and credentials', { NODE_ENV: 'production', PAYPAL_MODE: 'live', ALLOW_REAL_PAYMENTS: 'true', PAYPAL_CLIENT_ID: 'test-id', PAYPAL_CLIENT_SECRET: 'test-secret' }, false],
]
let failures = 0
for (const [name, values, expectError] of scenarios) {
  const child = spawnSync(process.execPath, ['--input-type=module', '-e', `import { env } from ${JSON.stringify(moduleUrl)}; console.log(env.paypalApiBase)`], {
    cwd: root,
    env: { ...process.env, ...values }, encoding: 'utf8', timeout: 10000,
  })
  const ok = expectError ? child.status !== 0 : child.status === 0
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${name}`)
  if (!ok) { failures++; process.stderr.write(child.stderr || child.stdout) }
}
process.exitCode = failures ? 1 : 0
