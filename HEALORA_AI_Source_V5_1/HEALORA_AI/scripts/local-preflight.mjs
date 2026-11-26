#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { readDotEnv, checkFreeDevelopmentConfig, probeOllama } from './local-preflight-core.mjs'
import { parseMongoTarget, probeLocalTcp, probeLocalBackend } from './service-probes.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const backendEnvPath = path.join(root, 'back_end', '.env')
const rootEnvPath = path.join(root, '.env')
const results = []
const add = (check, status, advice) => results.push({ check, status, advice })
const nodeMajor = Number(process.versions.node.split('.')[0])
add('Node.js runtime', nodeMajor >= 22 ? 'PASS' : 'BLOCKED', nodeMajor >= 22 ? 'Node version suitable for local checks; check Vite engine requirement before build.' : 'Install Node.js 22 LTS or newer supported by Vite.')

let backendEnv = {}
if (!fs.existsSync(backendEnvPath)) {
  add('Backend configuration', 'BLOCKED', 'Run node scripts/create-local-config.mjs, then review back_end/.env')
} else {
  backendEnv = readDotEnv(fs.readFileSync(backendEnvPath, 'utf8'))
  const check = checkFreeDevelopmentConfig(backendEnv)
  add('Backend zero-purchase configuration', check.ok ? 'PASS' : 'FAIL', [...check.issues, ...check.warnings].join('; ') || 'Ollama + Sandbox + local-only development configuration')
}
add('Root configuration', fs.existsSync(rootEnvPath) ? 'PASS' : 'BLOCKED', fs.existsSync(rootEnvPath) ? 'Found .env' : 'Run node scripts/create-local-config.mjs')

for (const [label, dir] of [['Frontend dependencies', root], ['Backend dependencies', path.join(root, 'back_end')]]) {
  const bin = path.join(dir, 'node_modules', '.bin', process.platform === 'win32' ? (label.startsWith('Frontend') ? 'vite.cmd' : 'vitest.cmd') : (label.startsWith('Frontend') ? 'vite' : 'vitest'))
  const found = fs.existsSync(bin)
  add(label, found ? 'PASS' : 'BLOCKED', found ? 'Required local test/build binary exists; actual build/test still required' : `Dependencies incomplete: run npm ci in ${path.relative(root, dir) || 'project root'}; node_modules folder alone is NOT enough`)
}

const check = await probeOllama({
  baseUrl: backendEnv.OLLAMA_URL || 'http://127.0.0.1:11434',
  chatModel: backendEnv.OLLAMA_CHAT_MODEL || 'qwen2.5:3b',
  embeddingModel: backendEnv.OLLAMA_EMBED_MODEL || 'nomic-embed-text',
})
add('Ollama and required models', check.ok ? 'PASS' : 'BLOCKED', check.ok ? 'Both models found' : `Check Ollama service; run: ollama pull ${backendEnv.OLLAMA_CHAT_MODEL || 'qwen2.5:3b'} and ollama pull ${backendEnv.OLLAMA_EMBED_MODEL || 'nomic-embed-text'}`)

const mongo = parseMongoTarget(backendEnv.MONGODB_URI || '')
if (!mongo.ok) {
  add('MongoDB local TCP', 'BLOCKED', 'Provide a single-host mongodb://localhost:27017 URI; SRV/cloud connection requires separate checks')
} else {
  const connection = await probeLocalTcp(mongo.host, mongo.port)
  add('MongoDB local TCP', connection.ok ? 'PASS' : 'BLOCKED', connection.ok ? 'TCP port reachable only; authentication and database operations NOT verified' : 'Start local MongoDB; confirm port and URI')
}

const backend = await probeLocalBackend(`http://127.0.0.1:${Number(backendEnv.PORT) || 4000}`)
add('Backend dependency readiness', backend.ok ? 'PASS' : 'BLOCKED', backend.ok ? 'Backend /api/monitoring/ready returned ready; application workflows still unverified' : 'Start backend and check GET /api/monitoring/ready (returns 503 until MongoDB and models are ready)')


const status = results.some(r => r.status === 'FAIL') ? 'FAIL' : results.some(r => r.status === 'BLOCKED') ? 'BLOCKED' : 'PASS'
const report = { timestamp: new Date().toISOString(), gate: 'PHASE_01', status, checks: results }
const output = path.join(root, 'docs', 'audit', 'LOCAL_PREFLIGHT_RESULT.json')
fs.mkdirSync(path.dirname(output), { recursive: true })
fs.writeFileSync(output, JSON.stringify(report, null, 2) + '\n')
for (const r of results) console.log(`[${r.status}] ${r.check}: ${r.advice}`)
console.log(`Gate 1 local preflight: ${status}; report: docs/audit/LOCAL_PREFLIGHT_RESULT.json`)
if (status !== 'PASS') process.exitCode = 1
