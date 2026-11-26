import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseMongoTarget, isLocalHost, probeLocalTcp, probeLocalBackend } from './service-probes.mjs'

test('extracts local MongoDB target without exposing URI password', () => {
  assert.deepEqual(parseMongoTarget('mongodb://tester:secret@127.0.0.1:27018/healora'), { ok: true, host: '127.0.0.1', port: 27018 })
})
test('rejects SRV and malformed MongoDB targets', () => {
  assert.equal(parseMongoTarget('mongodb+srv://cluster.example.com/db').ok, false)
  assert.equal(parseMongoTarget('garbage').ok, false)
})
test('only permits local TCP connectivity probing', async () => {
  assert.equal(isLocalHost('localhost'), true)
  assert.equal((await probeLocalTcp('example.com', 27017)).reason, 'non_local_or_invalid_target')
  assert.equal((await probeLocalTcp('127.0.0.1', 0)).ok, false)
})
test('can test TCP port without claiming database authentication', async () => {
  const result = await probeLocalTcp('127.0.0.1', 27017, { connector: async () => ({ ok: true, level: 'tcp_only' }) })
  assert.equal(result.level, 'tcp_only')
})
test('backend readiness requires actual ready response', async () => {
  const ok = await probeLocalBackend('http://localhost:4000', { fetchImpl: async () => ({ ok: true, json: async () => ({ status: 'ready' }) }) })
  assert.equal(ok.ok, true)
  const notReady = await probeLocalBackend('http://localhost:4000', { fetchImpl: async () => ({ ok: false, status: 503 }) })
  assert.equal(notReady.reason, 'dependencies_unavailable')
})
test('rejects non-local backend URLs to avoid arbitrary outbound requests', async () => {
  const r = await probeLocalBackend('https://remote.example.com')
  assert.equal(r.reason, 'non_local_target')
})
