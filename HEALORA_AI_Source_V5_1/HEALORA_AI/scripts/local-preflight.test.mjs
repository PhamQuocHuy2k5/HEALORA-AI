import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readDotEnv, checkFreeDevelopmentConfig, checkModelNames, probeOllama } from './local-preflight-core.mjs'
const safe = { NODE_ENV: 'development', AI_PROVIDER: 'ollama', PAYPAL_MODE: 'sandbox', ALLOW_REAL_PAYMENTS: 'false', JWT_SECRET: 'randomized-non-placeholder-secret', MEMORY_ENCRYPTION_KEY: 'a'.repeat(64) }
test('reads dotenv without changing its source', () => {
  assert.deepEqual(readDotEnv('# test\nAI_PROVIDER="ollama"\nPAYPAL_MODE=sandbox'), { AI_PROVIDER: 'ollama', PAYPAL_MODE: 'sandbox' })
})
test('accepts legitimate no-purchase local configuration', () => assert.equal(checkFreeDevelopmentConfig(safe).ok, true))
test('rejects live payment and gateway combinations', () => {
  const r = checkFreeDevelopmentConfig({ ...safe, AI_PROVIDER: 'gateway', PAYPAL_MODE: 'live', ALLOW_REAL_PAYMENTS: 'true' })
  assert.equal(r.ok, false)
  assert.equal(r.issues.length, 3)
})
test('rejects missing secrets and production mode', () => {
  assert.equal(checkFreeDevelopmentConfig({ ...safe, NODE_ENV: 'production', JWT_SECRET: 'PLACEHOLDER', MEMORY_ENCRYPTION_KEY: 'x' }).issues.length, 3)
})
test('recognizes canonical and latest model tags but not partial wrong names', () => {
  assert.deepEqual(checkModelNames([{ name: 'qwen2.5:3b' }, { name: 'nomic-embed-text:latest' }], 'qwen2.5:3b', 'nomic-embed-text'), { chatReady: true, embeddingReady: true })
  assert.equal(checkModelNames(['qwen2.5:30b'], 'qwen2.5:3b', 'nomic-embed-text').chatReady, false)
})
test('probes Ollama with a mocked response', async () => {
  const response = await probeOllama({ fetchImpl: async () => ({ ok: true, json: async () => ({ models: [{ name: 'qwen2.5:3b' }, { name: 'nomic-embed-text:latest' }] }) }) })
  assert.equal(response.ok, true)
})
test('keeps upstream errors private', async () => {
  const response = await probeOllama({ fetchImpl: async () => { throw new Error('API_KEY=secret') } })
  assert.deepEqual(response, { ok: false, reason: 'unreachable' })
})
test('rejects malformed upstream model payload', async () => {
  const response = await probeOllama({ fetchImpl: async () => ({ ok: true, json: async () => ({ models: null }) }) })
  assert.equal(response.reason, 'invalid_payload')
})
