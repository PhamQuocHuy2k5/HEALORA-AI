#!/usr/bin/env node
/** Local-only, dependency-free inference smoke test. No personal health data is sent. */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { readDotEnv } from './local-preflight-core.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export function localOllamaUrl(input) {
  try {
    const u = new URL(input)
    if (u.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(u.hostname) || u.username || u.password || u.search || u.hash) return null
    return u.origin
  } catch { return null }
}

export async function verifyOllamaInference({ baseUrl, chatModel, embedModel, fetchImpl = fetch, timeoutMs = 90000 }) {
  const safeBase = localOllamaUrl(baseUrl)
  if (!safeBase) return { status: 'BLOCKED', checks: [{ name: 'local_url', status: 'FAIL', reason: 'Only loopback Ollama HTTP is permitted' }] }
  const checks = []
  async function request(endpoint, payload) {
    const response = await fetchImpl(`${safeBase}${endpoint}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload), signal: AbortSignal.timeout(timeoutMs),
    })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    return response.json()
  }
  try {
    const result = await request('/api/chat', { model: chatModel, stream: false, keep_alive: '1m', options: { num_predict: 24 }, messages: [{ role: 'user', content: 'Reply with exactly the word READY.' }] })
    const answer = result?.message?.content
    if (typeof answer !== 'string' || !answer.trim()) throw new Error('Chat returned no text')
    checks.push({ name: 'real_chat_generation', status: 'PASS', detail: 'Received non-empty model-generated text (contents omitted)' })
  } catch (err) { checks.push({ name: 'real_chat_generation', status: 'BLOCKED', reason: String(err.message).slice(0, 160) }) }
  try {
    const result = await request('/api/embed', { model: embedModel, input: 'HEALORA AI local integration smoke test' })
    const vectors = result?.embeddings
    if (!Array.isArray(vectors) || !Array.isArray(vectors[0]) || vectors[0].length < 2 || !vectors[0].every(Number.isFinite)) throw new Error('Embedding response contains no valid vector')
    checks.push({ name: 'real_embedding_generation', status: 'PASS', dimensions: vectors[0].length })
  } catch (err) { checks.push({ name: 'real_embedding_generation', status: 'BLOCKED', reason: String(err.message).slice(0, 160) }) }
  return { status: checks.every(c => c.status === 'PASS') ? 'PASS' : 'BLOCKED', checks }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const envFile = path.join(root, 'back_end', '.env')
  const vars = fs.existsSync(envFile) ? readDotEnv(fs.readFileSync(envFile, 'utf8')) : {}
  const report = await verifyOllamaInference({
    baseUrl: vars.OLLAMA_URL || 'http://127.0.0.1:11434',
    chatModel: vars.OLLAMA_CHAT_MODEL || 'qwen2.5:3b',
    embedModel: vars.OLLAMA_EMBED_MODEL || 'nomic-embed-text',
  })
  const output = path.join(root, 'docs', 'audit', 'OLLAMA_INFERENCE_RESULT.json')
  fs.mkdirSync(path.dirname(output), { recursive: true })
  fs.writeFileSync(output, JSON.stringify({ generatedAt: new Date().toISOString(), ...report }, null, 2) + '\n')
  for (const check of report.checks) console.log(`[${check.status}] ${check.name}: ${check.detail || check.reason || `dimensions=${check.dimensions}`}`)
  console.log(`Ollama inference verification: ${report.status}`)
  if (report.status !== 'PASS') process.exitCode = 1
}
