import assert from 'node:assert/strict'
import { test } from 'node:test'
import { localOllamaUrl, verifyOllamaInference } from './verify-ollama-inference.mjs'

test('only permits local Ollama, never external or authenticated URLs', () => {
  assert.equal(localOllamaUrl('http://127.0.0.1:11434'), 'http://127.0.0.1:11434')
  assert.equal(localOllamaUrl('https://localhost:11434'), null)
  assert.equal(localOllamaUrl('http://example.com:11434'), null)
  assert.equal(localOllamaUrl('http://user:secret@localhost:11434'), null)
})
test('succeeds only when chat and embed return real-shaped outputs', async () => {
  const visited = []
  const fetchImpl = async (url, options) => {
    visited.push([url, JSON.parse(options.body)])
    return { ok: true, json: async () => url.endsWith('/api/chat') ? ({ message: { content: 'READY' } }) : ({ embeddings: [[0.1, 0.2, 0.3]] }) }
  }
  const result = await verifyOllamaInference({ baseUrl: 'http://localhost:11434', chatModel: 'test-chat', embedModel: 'test-embed', fetchImpl })
  assert.equal(result.status, 'PASS')
  assert.equal(visited.length, 2)
  assert.equal(visited[0][1].model, 'test-chat')
  assert.equal(visited[1][1].model, 'test-embed')
})
test('never treats empty chat output as a passed integration check', async () => {
  const fetchImpl = async (url) => ({ ok: true, json: async () => url.endsWith('/api/chat') ? ({ message: { content: '' } }) : ({ embeddings: [[0.1, 0.2]] }) })
  const result = await verifyOllamaInference({ baseUrl: 'http://localhost:11434', chatModel: 'a', embedModel: 'b', fetchImpl })
  assert.equal(result.status, 'BLOCKED')
  assert.equal(result.checks[0].status, 'BLOCKED')
})
test('bad embedding and HTTP errors must block readiness', async () => {
  const fetchImpl = async url => url.endsWith('/api/chat') ? ({ ok: false, status: 503 }) : ({ ok: true, json: async () => ({ embeddings: [[]] }) })
  const result = await verifyOllamaInference({ baseUrl: 'http://localhost:11434', chatModel: 'a', embedModel: 'b', fetchImpl })
  assert.equal(result.status, 'BLOCKED')
  assert.equal(result.checks.length, 2)
})
