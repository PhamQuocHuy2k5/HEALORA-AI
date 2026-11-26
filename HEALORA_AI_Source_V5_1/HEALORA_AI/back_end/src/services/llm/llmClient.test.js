import { afterEach, describe, expect, it, vi } from 'vitest'
import { callLLM } from './llmClient.js'

vi.mock('../../config/env.js', () => ({ env: { aiProvider: 'ollama', ollamaChatModel: 'local-model',
  llmBaseUrl: 'http://127.0.0.1:11434/v1', llmApiKey: 'ollama-local' } }))
afterEach(() => vi.unstubAllGlobals())

describe('LLM cancellation and deadline', () => {
  const pendingFetch = (_url, { signal }) => new Promise((_resolve, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason), { once: true })
  })
  it('enforces the timeout even when a caller supplies a live cancellation signal', async () => {
    vi.stubGlobal('fetch', pendingFetch)
    const controller = new AbortController()
    await expect(callLLM({ messages: [], signal: controller.signal, timeoutMs: 20 })).rejects.toHaveProperty('name', 'TimeoutError')
    expect(controller.signal.aborted).toBe(false)
  })
  it('honors caller cancellation before the timeout', async () => {
    vi.stubGlobal('fetch', pendingFetch)
    const controller = new AbortController()
    const response = callLLM({ messages: [], signal: controller.signal, timeoutMs: 1000 })
    controller.abort()
    await expect(response).rejects.toHaveProperty('name', 'AbortError')
  })
  it('does not copy provider error bodies into exceptions or health-data logs', async () => {
    const cancel = vi.fn(), text = vi.fn().mockResolvedValue('PRIVATE_HEALTH_FIXTURE')
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 503, text, body: { cancel } }))
    await expect(callLLM({ messages: [] })).rejects.toThrow('LLM endpoint returned HTTP 503.')
    expect(text).not.toHaveBeenCalled(); expect(cancel).toHaveBeenCalledOnce()
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ error: { message: 'PRIVATE_HEALTH_FIXTURE' } }) }))
    await expect(callLLM({ messages: [] })).rejects.toThrow('LLM provider returned an error.')
  })
})
