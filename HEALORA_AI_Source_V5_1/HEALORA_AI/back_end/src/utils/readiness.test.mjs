import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checkOllama, checkCoreReadiness } from './readiness.js'

const fakeFetch = (models) => async () => ({ ok: true, json: async () => ({ models: models.map(name => ({ name })) }) })

test('readiness reports ready only when mongo and both Ollama models are available', async () => {
  const ol = () => checkOllama({ baseUrl: 'http://localhost:11434', chatModel: 'qwen2.5:3b', embedModel: 'nomic-embed-text', fetchImpl: fakeFetch(['qwen2.5:3b', 'nomic-embed-text:latest']) })
  const result = await checkCoreReadiness({ mongodbConnected: true, aiProvider: 'ollama', ollamaCheck: ol })
  assert.equal(result.status, 'ready')
  assert.equal(result.dependencies.ai.embeddingModelReady, true)
})

test('missing embedding model blocks readiness', async () => {
  const res = await checkOllama({ baseUrl: 'http://localhost:11434', chatModel: 'qwen2.5:3b', embedModel: 'nomic-embed-text', fetchImpl: fakeFetch(['qwen2.5:3b']) })
  assert.equal(res.healthy, false)
  assert.equal(res.embeddingModelReady, false)
})

test('non-200 and unreachable Ollama do not leak details', async () => {
  const args = { baseUrl: 'http://localhost:11434', chatModel: 'qwen2.5:3b', embedModel: 'nomic-embed-text' }
  const down = await checkOllama({ ...args, fetchImpl: async () => { throw new Error('secret password') } })
  assert.deepEqual(down, { healthy: false, reason: 'unreachable' })
  const bad = await checkOllama({ ...args, fetchImpl: async () => ({ ok: false }) })
  assert.deepEqual(bad, { healthy: false, reason: 'unavailable' })
})

test('Mongo disconnected blocks readiness even when AI is up', async () => {
  const result = await checkCoreReadiness({ mongodbConnected: false, aiProvider: 'ollama', ollamaCheck: async () => ({ healthy: true }) })
  assert.equal(result.status, 'not_ready')
})

test('external AI provider is not incorrectly reported ready', async () => {
  const result = await checkCoreReadiness({ mongodbConnected: true, aiProvider: 'gateway', ollamaCheck: async () => { throw Error('should not call') } })
  assert.equal(result.status, 'not_ready')
})

test('invalid Ollama response is rejected', async () => {
  const result = await checkOllama({ baseUrl: 'http://localhost:11434', chatModel: 'x', embedModel: 'y', fetchImpl: async () => ({ ok: true, json: async () => ({ unexpected: [] }) }) })
  assert.equal(result.reason, 'invalid_response')
})

test('readiness is blocked by an unready RAG provider even if MongoDB and Ollama are healthy', async () => {
  const result = await checkCoreReadiness({ mongodbConnected: true, aiProvider: 'ollama',
    ollamaCheck: async () => ({ healthy: true }), ragCheck: async () => ({ healthy: false, reason: 'graph_unavailable' }) })
  assert.equal(result.status, 'not_ready')
  assert.equal(result.dependencies.rag.reason, 'graph_unavailable')
})
