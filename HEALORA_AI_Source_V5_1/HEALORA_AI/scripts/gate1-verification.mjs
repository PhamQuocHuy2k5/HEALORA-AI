/** Reproducible, dependency-free Gate 1 checks; NOT a substitute for E2E tests. */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = file => fs.readFileSync(path.join(root, file), 'utf8')
const json = file => JSON.parse(read(file))
const results = []
function check(id, description, verify) {
  try { const detail = verify(); if (detail === false) throw Error('required condition missing'); results.push({ id, description, status: 'PASS' }); }
  catch (e) { results.push({ id, description, status: 'FAIL', reason: String(e.message) }); }
}
for (const dir of ['.', 'back_end']) {
  check(`LOCK-${dir}`, `manifest and lockfile names match for ${dir}`, () => {
    const p = json(`${dir}/package.json`), l = json(`${dir}/package-lock.json`)
    return p.name === l.name && p.version === l.version && l.packages?.['']?.name === p.name
  })
}
check('LOCAL-AI', 'local Ollama is configured as default provider', () => /aiProvider:\s*\(process\.env\.AI_PROVIDER \|\| 'ollama'\)/.test(read('back_end/src/config/env.js')))
check('PAYMENT-SANDBOX', 'Sandbox is default and live mode has explicit opt-in guard', () => {
  const s = read('back_end/src/config/env.js')
  return s.includes("PAYPAL_MODE || 'sandbox'") && s.includes("ALLOW_REAL_PAYMENTS !== 'true'")
})
check('GUEST-QUOTA', 'guest limiter does not trust arbitrary client session ID', () => {
  const s = read('back_end/src/middleware/rateLimiters.js')
  return /keyGenerator:\s*\(req\)\s*=>\s*req\.ip/.test(s) && !/keyGenerator:\s*\(req\)\s*=>\s*req\.headers\[['"]x-guest-session-id/.test(s)
})
check('MEDICAL-DISCLAIMER', 'every rendered non-user chat response references disclaimer component', () => {
  const bubble = read('src/components/MessageBubble.jsx')
  const disclaimer = read('src/components/MedicalDisclaimer.jsx')
  const approvedCopy = read('src/constants/medicalDisclaimer.js')
  // The safety notice is intentionally centralized in a dedicated constant,
  // not duplicated inside the presentational component.
  return bubble.includes('!isUser && (content || streaming) && <MedicalDisclaimer')
    && disclaimer.includes('getMedicalDisclaimer(lang)')
    && approvedCopy.includes('không thay thế việc thăm khám')
    && approvedCopy.includes('artificial intelligence')
})
check('DOCKER-OLLAMA', 'development compose wires Ollama on host and removes legacy 9Router dependency', () => {
  const s = read('docker-compose.yml')
  return s.includes('host.docker.internal') && !/^\s*ninerouter:\s*$/m.test(s)
})
check('IGNORE-SECRETS', 'gitignore covers local credentials', () => {
  const s = read('.gitignore')
  return /^\.env$/m.test(s) || /^\.env\*/m.test(s)
})
check('DOC-FREE', 'local AI setup guide exists', () => read('docs/LOCAL_AI_SETUP.md').includes('Ollama'))
const summary = Object.fromEntries(['PASS','FAIL'].map(s => [s, results.filter(r => r.status === s).length]))
const report = { generatedAt: new Date().toISOString(), scope: 'static code/config assertions only; no integration or medical accuracy verification', summary, results }
fs.writeFileSync(path.join(root, 'docs', 'GATE1_VERIFICATION_RESULT.json'), JSON.stringify(report, null, 2) + '\n')
for (const item of results) console.log(`${item.status} ${item.id}${item.reason ? ': '+item.reason : ''}`)
console.log(JSON.stringify(summary))
if (summary.FAIL) process.exitCode = 1
