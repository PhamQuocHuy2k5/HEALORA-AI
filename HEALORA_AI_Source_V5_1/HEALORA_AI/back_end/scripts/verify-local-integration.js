import 'dotenv/config'
import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import mongoose from 'mongoose'
import { env } from '../src/config/env.js'
import { createDevelopmentAccount } from '../src/services/auth/devAccounts.js'
import { UserModel } from '../src/db/user.model.js'
import { ConversationModel } from '../src/db/conversation.model.js'
import { SystemLogModel } from '../src/db/systemLog.model.js'
import { PaymentModel } from '../src/db/payment.model.js'
import { FeedbackModel } from '../src/db/feedback.model.js'
import { hashPassword } from '../src/utils/passwordHash.js'
import { MEDICAL_DISCLAIMERS } from '../src/utils/medicalSafety.js'
import { AuthSessionModel } from '../src/db/auth_session.model.js'
import { clearAuthCache, isSessionRevoked } from '../src/services/auth/authCache.js'
import { verifySessionToken } from '../src/utils/jwt.js'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'
import { runMemoryExtractionPass } from '../src/services/memory/memoryExtractor.js'
import { UserMemoryModel } from '../src/db/user_memory.model.js'
import { getUserMemorySettings } from '../src/db/user_memory_settings.model.js'
import { decryptText } from '../src/utils/memoryCrypto.js'
import { getActiveMemoryContext } from '../src/services/memory/memoryRetrieval.js'

if (!/^\/healora_test_[a-f0-9]{20}$/.test(new URL(env.mongodbUri).pathname)) throw new Error('Run through the isolated test wrapper; application databases are forbidden.')

const startIsolatedServer = process.argv.includes('--start-server')
const url = new URL(process.env.INTEGRATION_API_URL || (startIsolatedServer ? 'http://127.0.0.1:4012' : 'http://127.0.0.1:4000'))
if (url.protocol !== 'http:' || !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) || url.username || url.password || url.pathname !== '/') {
  throw new Error('Integration checks only target a local backend origin.')
}
if (env.isProd) throw new Error('Development integration checks must not run in production.')
const base = url.origin
const runId = randomBytes(5).toString('hex')
const createdIds = []
const conversationId = `integration-${randomUUID()}`
const results = []
let admin, member, legacy, adminCookie, memberCookie, answer
let password = randomBytes(24).toString('base64url')
let backendProcess

async function check(name, fn) {
  try { await fn(); results.push({ name, status: 'PASS' }); console.log(`PASS ${name}`) }
  catch (error) {
    const frame = error.stack?.split('\n').find(line => /verify-local-integration\.js:\d+:\d+/.test(line))?.trim() || ''
    const safeHttpDetail = /^Vietnamese turn \d+ returned HTTP \d{3}(?: apiError=[a-z_]+)?/.exec(error.message || '')?.[0] || ''
    const safeTopicSwitchDetail = name.startsWith('Unsupported current topic')
      ? (/^topic-switch reply omitted disclaimer; statusTrace=[a-z_,]+; responseLength=\d+; hasErrorMarker=(?:true|false); backendErrorKind=[a-z_0-9]+$/.exec(error.message || '')?.[0] || '')
      : ''
    const safeConversationDetail = /^chat turn returned no user-facing content; statusTrace=[a-z_,]+; responseLength=\d+; backendErrorKind=[a-z_0-9]+$/.exec(error.message || '')?.[0] || ''
    results.push({ name, status: 'FAIL', reason: error.code || error.name || 'Error' })
    console.log(`FAIL ${name}: ${error.code || error.name || 'Error'} ${safeHttpDetail} ${safeTopicSwitchDetail} ${safeConversationDetail} ${frame} (sensitive values omitted)`)
    throw error
  }
}
async function api(path, { method = 'GET', body, cookie, headers = {} } = {}) {
  return fetch(`${base}${path}`, { method, headers: {
    'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}), ...headers,
  }, ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout(120000) })
}
async function signin(identity) {
  const response = await api('/api/auth/signin', { method: 'POST', body: { ...identity, password, role: 'admin' } })
  assert.equal(response.status, 200)
  const user = (await response.json()).user
  const cookie = response.headers.getSetCookie()[0]?.split(';')[0]
  assert.ok(cookie)
  return { user, cookie }
}

try {
  if (startIsolatedServer) {
    // Refuse to reuse an occupied port: the test must execute this source tree.
    try {
      await fetch(`${base}/api/monitoring/health`, { signal: AbortSignal.timeout(500) })
      throw new Error('Integration port already occupied.')
    } catch (error) { if (error.message === 'Integration port already occupied.') throw error }
    backendProcess = spawn(process.execPath, [fileURLToPath(new URL('../src/server.js', import.meta.url))], {
      cwd: fileURLToPath(new URL('../', import.meta.url)),
      env: { ...process.env, PORT: url.port || '4012', HOST: '127.0.0.1' }, stdio: 'ignore', windowsHide: true,
    })
    let online = false
    for (let attempt = 0; attempt < 40; attempt++) {
      if (backendProcess.exitCode !== null) throw new Error('Isolated backend startup failed.')
      try {
        const response = await fetch(`${base}/api/monitoring/ready`, { signal: AbortSignal.timeout(1000) })
        if (response.ok) { online = true; break }
      } catch { /* Startup is still in progress. */ }
      await delay(500)
    }
    assert.ok(online, 'Isolated backend did not become ready.')
    console.log('Started isolated loopback backend from current source.')
  }
  await mongoose.connect(env.mongodbUri, { serverSelectionTimeoutMS: 8000 })
  await FeedbackModel.init()
  await check('MongoDB connection, local Ollama models and reviewed RAG readiness', async () => {
    const response = await api('/api/monitoring/ready')
    assert.equal(response.status, 200)
    const result = await response.json()
    assert.equal(result.dependencies.mongodb.healthy, true)
    assert.equal(result.dependencies.ai.chatModelReady, true)
    assert.equal(result.dependencies.ai.embeddingModelReady, true)
    assert.equal(result.dependencies.rag.provider, 'local_documents')
    assert.equal(result.dependencies.rag.graphEnabled, false)
  })
  await check('Secure development account creation with actual MongoDB unique indexes', async () => {
    admin = await createDevelopmentAccount({ username: `it_admin_${runId}`, email: `admin-${runId}@example.invalid`, password, role: 'admin' })
    createdIds.push(admin.id)
    member = await createDevelopmentAccount({ username: `it_user_${runId}`, email: `user-${runId}@example.invalid`, password, role: 'user' })
    createdIds.push(member.id)
    const index = (await UserModel.collection.indexes()).find(index => index.key.usernameKey === 1)
    assert.equal(index.unique, true)
    assert.ok(index.partialFilterExpression)
    const duplicateId = randomUUID()
    createdIds.push(duplicateId)
    await assert.rejects(UserModel.create({ id: duplicateId, name: 'Duplicate test', email: `dup-${runId}@example.invalid`,
      username: member.username.toUpperCase(), role: 'user', provider: 'form', passwordHash: member.passwordHash, planId: 'free' }), error => error.code === 11000)
  })
  await check('Real username login, normalized case, preserved roles and safe account response', async () => {
    const a = await signin({ identifier: ` ${admin.username.toUpperCase()} ` })
    const m = await signin({ username: member.username })
    assert.equal(a.user.role, 'admin')
    assert.equal(m.user.role, 'user')
    for (const user of [a.user, m.user]) {
      for (const key of ['passwordHash', 'billingToken', 'billingDetails', 'usernameKey']) assert.equal(key in user, false)
    }
    adminCookie = a.cookie; memberCookie = m.cookie
  })
  await check('Legacy email-only account login remains compatible', async () => {
    const id = randomUUID(); createdIds.push(id)
    legacy = await UserModel.create({ id, name: 'Legacy integration account', email: `legacy-${runId}@example.invalid`,
      passwordHash: await hashPassword(password), role: 'user', planId: 'free', provider: 'form' })
    const result = await signin({ email: legacy.email.toUpperCase() })
    assert.equal(result.user.id, id)
  })
  await check('Admin dashboard and monitoring APIs accept admin cookie', async () => {
    for (const path of ['/api/admin/stats/overview', '/api/admin/users', '/api/monitoring/metrics']) {
      assert.equal((await api(path, { cookie: adminCookie })).status, 200)
    }
  })
  await check('Admin knowledge catalog returns reviewed versions and rights metadata while ordinary users are denied', async () => {
    const response = await api('/api/admin/knowledge-base', { cookie: adminCookie })
    assert.equal(response.status, 200)
    const { catalog } = await response.json()
    assert.equal(catalog.configuredProvider, 'local')
    assert.equal(catalog.localCatalog.graphEnabled, false)
    assert.equal(catalog.documents.length, 2)
    for (const doc of catalog.documents) { assert.equal(doc.license, 'OGL-UK-3.0'); assert.ok(doc.reviewBy); assert.ok(doc.sourceVersion); assert.ok(doc.url.startsWith('https://www.nhs.uk/')) }
    assert.equal((await api('/api/admin/knowledge-base', { cookie: memberCookie })).status, 403)
    assert.equal((await api('/api/admin/ai-evaluation', { cookie: memberCookie })).status, 403)
  })
  await check('Dashboard counts saved conversations separately from AI requests and excludes old symptom tags', async () => {
    const before = (await (await api('/api/admin/stats/overview', { cookie: adminCookie })).json()).overview
    const symptom = `integration_symptom_${runId}`
    await ConversationModel.insertMany([
      { id: `${conversationId}-metric1`, userId: member.id, title: 'Metric fixture 1', specialtyId: 'health_consultation', symptomsMatched: [symptom], messages: [] },
      { id: `${conversationId}-metric2`, userId: member.id, title: 'Metric fixture 2', specialtyId: 'health_consultation', symptomsMatched: [symptom], messages: [] },
      { id: `${conversationId}-old`, userId: member.id, title: 'Old metric fixture', specialtyId: 'health_consultation', symptomsMatched: [`old_${runId}`], messages: [], createdAt: new Date(Date.now() - 40 * 86400000) },
    ])
    await SystemLogModel.insertMany([1, 2, 3].map(n => ({ id: `${conversationId}-perf${n}`, type: 'perf', message: 'Integration metric fixture', meta: { userId: member.id, durationMs: n * 10 } })))
    const after = (await (await api('/api/admin/stats/overview', { cookie: adminCookie })).json()).overview
    assert.equal(after.chatCounts.month - before.chatCounts.month, 2)
    assert.equal(after.requestCounts.month - before.requestCounts.month, 3)
    assert.equal(after.reportingWindowDays, 30)
    assert.ok(!after.topSymptoms.some(item => item._id === `old_${runId}`))
    // The API returns only the top six tags; verify the full stored records too.
    assert.equal(await ConversationModel.countDocuments({ userId: member.id, symptomsMatched: symptom }), 2)
  })
  await check('Payment summaries keep real currencies separate and admin responses omit sensitive payment fields', async () => {
    await PaymentModel.insertMany([
      { id: `${conversationId}-usd`, userId: member.id, planId: 'pro', amount: 3.99, currency: 'USD', status: 'success', paymentGateway: 'paypal', billingToken: `${conversationId}-private` },
      { id: `${conversationId}-vnd`, userId: member.id, planId: 'pro', amount: 99000, currency: 'VND', status: 'success', paymentGateway: 'momo' },
      { id: `${conversationId}-unknown`, userId: member.id, planId: 'pro', amount: 1, status: 'success', paymentGateway: 'paypal' },
    ])
    const overview = (await (await api('/api/admin/stats/overview', { cookie: adminCookie })).json()).overview
    for (const currency of ['USD', 'VND', 'UNKNOWN']) assert.ok(overview.revenueByCurrency.some(item => item.currency === currency && item.count >= 1))
    const result = await (await api('/api/admin/payments?limit=100', { cookie: adminCookie })).json()
    assert.ok(result.payments.some(item => item.id === `${conversationId}-usd` && item.currency === 'USD'))
    for (const item of result.payments) {
      for (const key of ['billingToken', 'paypalCaptureId', '_id']) assert.equal(key in item, false)
      for (const key of ['passwordHash', 'billingToken', 'billingDetails']) assert.equal(key in item.user, false)
    }
  })
  await check('Ordinary user cannot access Admin API or monitoring telemetry', async () => {
    assert.equal((await api('/api/admin/stats/overview', { cookie: memberCookie })).status, 403)
    assert.equal((await api('/api/admin/users/' + member.id, { method: 'PATCH', cookie: memberCookie, body: { role: 'admin' } })).status, 403)
    assert.equal((await api('/api/monitoring/metrics', { cookie: memberCookie })).status, 403)
    assert.equal((await UserModel.findOne({ id: member.id }).lean()).role, 'user')
  })
  await check('Cross-origin login CSRF and Mongo operator credential injection are rejected', async () => {
    assert.equal((await api('/api/auth/signin', { method: 'POST', headers: { Origin: 'https://attacker.example' }, body: { identifier: member.username, password } })).status, 403)
    assert.equal((await api('/api/auth/signin', { method: 'POST', body: { identifier: { $ne: null }, password } })).status, 400)
  })
  await check('Shortness of breath with chest pain receives emergency guidance and MedicalDisclaimer', async () => {
    const response = await api('/api/chat', { method: 'POST', cookie: memberCookie, body: {
      messages: [{ role: 'user', content: 'I have shortness of breath and chest pain.' }],
      specialtyId: 'health_consultation', lang: 'en', sessionMemoryPaused: true,
    } })
    assert.equal(response.status, 200)
    const text = (await response.text()).replace(/__STATUS__:[^\n]+\n/g, '')
    assert.ok(text.includes('emergency services now'))
    assert.ok(text.includes(MEDICAL_DISCLAIMERS.en))
    assert.ok(!text.includes('nhs.uk'))
    assert.ok(!text.includes('How old are you?'))
  })
  await check('Source-grounded symptom reply asks for relevant details and includes MedicalDisclaimer', async () => {
    const response = await api('/api/chat', { method: 'POST', cookie: memberCookie, body: {
      messages: [{ role: 'user', content: 'I have a headache. What general information is available?' }],
      specialtyId: 'health_consultation', lang: 'en', conversationId, sessionMemoryPaused: true,
    } })
    assert.equal(response.status, 200)
    answer = (await response.text()).replace(/__STATUS__:[^\n]+\n/g, '')
    assert.ok(answer.includes('https://www.nhs.uk/symptoms/headaches/'))
    assert.ok(answer.includes(MEDICAL_DISCLAIMERS.en))
    // The retrieved headache adaptation is general-scope. Age is only required
    // for age-restricted sources, while onset remains a relevant symptom follow-up.
    assert.ok(!answer.includes('How old are you?'))
    assert.ok(answer.includes('When did the symptom start for you?'))
    assert.ok(answer.includes('Open Government Licence v3.0'))
    assert.ok(!/\d+(?:[.,]\d+)?\s*%/.test(answer))
    const log = await SystemLogModel.findOne({ type: 'perf', 'meta.userId': member.id }).lean()
    assert.ok(log)
    assert.equal(log.meta.modelMode, 'local_conversation_router')
    assert.equal(log.meta.answerMode, 'ollama_grounded')
    assert.equal(log.meta.generationUsed, true)
    assert.equal(log.meta.graphUsed, false)
    assert.ok(log.meta.sourcesUsed.includes('headache-information-2026-11-17'))
  })
  await check('Vietnamese headache follow-ups preserve onset/severity context and summarize English RAG naturally', async () => {
    const thread = [{ role: 'user', content: 'Nhức đầu' }]
    const replies = []
    const userFollowups = ['Mới hôm qua', 'Đau mức vừa']
    for (let turnIndex = 0; turnIndex < 3; turnIndex++) {
      const requestStartedAt = new Date()
      if (turnIndex > 0) thread.push({ role: 'user', content: userFollowups[turnIndex - 1] })
      const response = await api('/api/chat', { method: 'POST', cookie: memberCookie, body: {
        messages: thread,
        specialtyId: 'health_consultation', lang: 'vi', conversationId, sessionMemoryPaused: true,
      } })
      if (response.status !== 200) {
        const errorBody = await response.text()
        const safeError = /conversation content exceeds/i.test(errorBody) ? 'conversation_too_large'
          : /each message cannot exceed/i.test(errorBody) ? 'message_too_large'
            : /invalid or empty message/i.test(errorBody) ? 'invalid_chat_message'
              : /invalid specialty, language or conversation/i.test(errorBody) ? 'invalid_request_metadata'
                : response.status === 429 ? 'quota_or_rate_limit' : 'unclassified_http_error'
        assert.equal(response.status, 200, `Vietnamese turn ${replies.length + 1} returned HTTP ${response.status} apiError=${safeError}`)
      }
      const rawReply = await response.text()
      const statusTrace = [...rawReply.matchAll(/__STATUS__:([a-z_]+)/g)].map(match => match[1]).join(',')
      const reply = rawReply.replace(/__STATUS__:[^\n]+\n/g, '')
      const backendError = await SystemLogModel.findOne({ type: 'error', 'meta.userId': member.id,
        createdAt: { $gte: requestStartedAt }, 'meta.error': { $exists: true } }).sort({ createdAt: -1 }).lean()
      assert.ok(reply.trim().length > MEDICAL_DISCLAIMERS.vi.length,
        `chat turn returned no user-facing content; statusTrace=${statusTrace || 'none'}; responseLength=${rawReply.length}; backendErrorKind=${backendError?.meta?.errorKind || 'unclassified'}`)
      replies.push(reply)
      thread.push({ role: 'assistant', content: reply })
    }

    const initialAnswer = replies[0].split('\n\n**Nguồn tham khảo:**')[0]
    assert.match(initialAnswer, /đau đầu|nhức đầu/i)
    assert.doesNotMatch(initialAnswer, /Headache self-care information includes|Hydration, regular meals/i)
    assert.ok(replies[0].includes('https://www.nhs.uk/symptoms/headaches/'))
    for (const reply of replies) assert.ok(reply.includes(MEDICAL_DISCLAIMERS.vi))
    assert.ok(replies[0].includes('Triệu chứng của bạn bắt đầu từ khi nào?'))
    assert.ok(replies[0].includes('Mức độ khó chịu ra sao'))
    assert.ok(!replies[1].includes('Triệu chứng của bạn bắt đầu từ khi nào?'))
    assert.ok(!replies[2].includes('Triệu chứng của bạn bắt đầu từ khi nào?'))
    assert.ok(!replies[2].includes('Mức độ khó chịu ra sao'))
    assert.ok(!replies.some(reply => /đauheadache/i.test(reply)))
  })
  await check('General health answer is generated by live local Ollama without invented citation', async () => {
    const response = await api('/api/chat', { method: 'POST', cookie: memberCookie, body: {
      messages: [{ role: 'user', content: 'What is a fever?' }],
      specialtyId: 'health_consultation', lang: 'en', sessionMemoryPaused: true,
    } })
    assert.equal(response.status, 200)
    const text = (await response.text()).replace(/__STATUS__:[^\n]+\n/g, '')
    assert.ok(text.trim().length > 80)
    assert.ok(!text.includes('[AI unavailable]'))
    assert.ok(text.includes('No relevant reviewed source was retrieved'))
    assert.ok(text.includes(MEDICAL_DISCLAIMERS.en))
    const log = await SystemLogModel.findOne({ type: 'perf', 'meta.userId': member.id, 'meta.responseIntent': 'general_health' }).sort({ createdAt: -1 }).lean()
    assert.ok(log)
    assert.equal(log.meta.modelMode, 'local_conversation_router')
    assert.equal(log.meta.answerMode, 'ollama_generated')
    assert.equal(log.meta.generationUsed, true)
    assert.equal(log.meta.sourcesUsed.length, 0)
  })
  await check('Low-signal and greeting inputs are routed without LLM while Vietnamese health topics use local AI safely', async () => {
    for (const content of ['fff', 'd', 'abc', 'alo', 'Xin chào']) {
      const response = await api('/api/chat', { method: 'POST', cookie: memberCookie, body: {
        messages: [{ role: 'user', content }], specialtyId: 'health_consultation', lang: 'vi', sessionMemoryPaused: true,
      } })
      assert.equal(response.status, 200)
      const text = (await response.text()).replace(/__STATUS__:[^\n]+\n/g, '')
      assert.ok(text.includes(MEDICAL_DISCLAIMERS.vi))
      assert.ok(text.length > MEDICAL_DISCLAIMERS.vi.length)
      assert.ok(!text.includes('[AI unavailable]'))
      assert.ok(!/\d+(?:[.,]\d+)?\s*%/.test(text))
    }
    const unclearLog = await SystemLogModel.findOne({ type: 'perf', 'meta.userId': member.id, 'meta.intent': 'unclear' }).sort({ createdAt: -1 }).lean()
    assert.ok(unclearLog)
    assert.equal(unclearLog.meta.generationUsed, undefined)
    assert.equal(unclearLog.meta.answerGenerationMs, undefined)

    for (const content of ['Sốt là gì?', 'Đau bụng là gì?', 'Tôi bị đau hậu môn.']) {
      const response = await api('/api/chat', { method: 'POST', cookie: memberCookie, body: {
        messages: [{ role: 'user', content }], specialtyId: 'health_consultation', lang: 'vi', sessionMemoryPaused: true,
      } })
      assert.equal(response.status, 200)
      const text = (await response.text()).replace(/__STATUS__:[^\n]+\n/g, '')
      assert.ok(text.trim().length > MEDICAL_DISCLAIMERS.vi.length)
      assert.ok(text.includes(MEDICAL_DISCLAIMERS.vi))
      assert.ok(!text.includes('[AI unavailable]'))
      assert.ok(!/\d+(?:[.,]\d+)?\s*%/.test(text))
      assert.ok(!/đauheadache/i.test(text))
    }
    const denialResponse = await api('/api/chat', { method: 'POST', cookie: memberCookie, body: {
      messages: [{ role: 'user', content: 'T\u00f4i kh\u00f4ng b\u1ecb s\u1ed1t.' }],
      specialtyId: 'health_consultation', lang: 'vi', sessionMemoryPaused: true,
    } })
    assert.equal(denialResponse.status, 200)
    const denialText = (await denialResponse.text()).replace(/__STATUS__:[^\n]+\n/g, '')
    assert.ok(denialText.includes(MEDICAL_DISCLAIMERS.vi))
    assert.ok(!denialText.includes('Tri\u1ec7u ch\u1ee9ng c\u1ee7a b\u1ea1n b\u1eaft \u0111\u1ea7u t\u1eeb khi n\u00e0o'))
    assert.ok(!denialText.includes('M\u1ee9c \u0111\u1ed9 kh\u00f3 ch\u1ecbu ra sao'))
    assert.ok(!denialText.includes('[AI unavailable]'))
    assert.ok(!/\d+(?:[.,]\d+)?\s*%/.test(denialText))
    const liveGeneration = await SystemLogModel.findOne({ type: 'perf', 'meta.userId': member.id, 'meta.responseIntent': 'general_health', 'meta.lang': 'vi' }).sort({ createdAt: -1 }).lean()
    assert.ok(liveGeneration)
    assert.equal(liveGeneration.meta.generationUsed, true)
    assert.equal(liveGeneration.meta.answerMode, 'ollama_generated')
    assert.equal(liveGeneration.meta.sourcesUsed.length, 0)

    const thread = [{ role: 'user', content: '\u0054\u00f4i b\u1ecb \u0111au \u0111\u1ea7u' }]
    const turns = []
    for (const content of [null, '\u0048\u00f4m qua v\u00e0 r\u1ea5t \u0111au', '\u004e\u1ed3i l\u00e2u th\u00ec \u0111au h\u01a1n']) {
      if (content) thread.push({ role: 'user', content })
      const requestStartedAt = new Date()
      const response = await api('/api/chat', { method: 'POST', cookie: memberCookie, body: {
        messages: thread, specialtyId: 'health_consultation', lang: 'vi', conversationId, sessionMemoryPaused: true,
      } })
      assert.equal(response.status, 200)
      const rawReply = await response.text()
      const statusTrace = [...rawReply.matchAll(/__STATUS__:([a-z_]+)/g)].map(match => match[1]).join(',')
      const reply = rawReply.replace(/__STATUS__:[^\n]+\n/g, '')
      const backendError = await SystemLogModel.findOne({ type: 'error', 'meta.userId': member.id,
        createdAt: { $gte: requestStartedAt }, 'meta.error': { $exists: true } }).sort({ createdAt: -1 }).lean()
      assert.ok(reply.trim().length > MEDICAL_DISCLAIMERS.vi.length,
        `chat turn returned no user-facing content; statusTrace=${statusTrace || 'none'}; responseLength=${rawReply.length}; backendErrorName=${backendError?.meta?.error || 'none'}`)
      assert.ok(reply.includes(MEDICAL_DISCLAIMERS.vi))
      assert.ok(!/\d+(?:[.,]\d+)?\s*%/.test(reply))
      turns.push(reply)
      thread.push({ role: 'assistant', content: reply })
    }
    assert.ok(turns[0].includes('M\u1ee9c \u0111\u1ed9 kh\u00f3 ch\u1ecbu ra sao'))
    assert.ok(!turns[1].includes('M\u1ee9c \u0111\u1ed9 kh\u00f3 ch\u1ecbu ra sao'))
    assert.ok(!turns[1].includes('Tri\u1ec7u ch\u1ee9ng c\u1ee7a b\u1ea1n b\u1eaft \u0111\u1ea7u t\u1eeb khi n\u00e0o'))
    assert.ok(!turns[2].includes('M\u1ee9c \u0111\u1ed9 kh\u00f3 ch\u1ecbu ra sao'))
    assert.ok(!turns[2].includes('Tri\u1ec7u ch\u1ee9ng c\u1ee7a b\u1ea1n b\u1eaft \u0111\u1ea7u t\u1eeb khi n\u00e0o'))
  })
  await check('Chat save/read workflow persists the real answer in MongoDB with owner isolation', async () => {
    const body = { id: conversationId, title: 'Integration headache information', specialtyId: 'health_consultation', lang: 'en',
      messages: [{ id: randomUUID(), role: 'user', content: 'I have a headache.' }, { id: randomUUID(), role: 'assistant', content: answer }] }
    assert.equal((await api('/api/chat/conversations', { method: 'POST', cookie: memberCookie, body })).status, 200)
    const saved = await ConversationModel.findOne({ id: conversationId, userId: member.id }).lean()
    assert.equal(saved.messages.at(-1).content, answer)
    const list = await (await api('/api/chat/conversations', { cookie: memberCookie })).json()
    assert.ok(list.conversations.some(c => c.id === conversationId))
    assert.equal((await api('/api/chat/conversations', { method: 'POST', cookie: adminCookie, body })).status, 404)
    const renamed = await api(`/api/chat/conversations/${encodeURIComponent(conversationId)}/title`, {
      method: 'PATCH', cookie: memberCookie, body: { title: 'Reviewed headache follow-up' },
    })
    assert.equal(renamed.status, 200)
    assert.equal((await renamed.json()).conversation.title, 'Reviewed headache follow-up')
    assert.equal((await ConversationModel.findOne({ id: conversationId, userId: member.id }).lean()).title, 'Reviewed headache follow-up')
    assert.equal((await api(`/api/chat/conversations/${encodeURIComponent(conversationId)}/title`, {
      method: 'PATCH', cookie: adminCookie, body: { title: 'Unauthorized rename' },
    })).status, 404)
    assert.equal((await api(`/api/chat/conversations/${encodeURIComponent(conversationId)}/title`, {
      method: 'PATCH', cookie: memberCookie, body: { title: '   ' },
    })).status, 400)
  })
  await check('Real response ratings persist once per owned assistant message and reject other users or user messages', async () => {
    const saved = await ConversationModel.findOne({ id: conversationId, userId: member.id }).lean()
    const messageId = saved.messages.find(message => message.role === 'assistant').id
    const body = { conversationId, messageId, rating: 'helpful', role: 'admin' }
    assert.equal((await api('/api/feedback/response', { method: 'POST', cookie: memberCookie, body })).status, 200)
    assert.equal((await api('/api/feedback/response', { method: 'POST', cookie: memberCookie, body: { ...body, rating: 'not_helpful' } })).status, 200)
    assert.equal(await FeedbackModel.countDocuments({ userId: member.id, conversationId, messageId }), 1)
    assert.equal((await FeedbackModel.findOne({ userId: member.id, conversationId, messageId }).lean()).responseRating, 'not_helpful')
    const history = await (await api('/api/feedback/me', { cookie: memberCookie })).json()
    assert.ok(history.feedbacks.some(item => item.messageId === messageId && item.responseRating === 'not_helpful'))
    for (const item of history.feedbacks) for (const field of ['metadata', 'adminNotes', 'userEmail']) assert.equal(field in item, false)
    assert.equal((await api('/api/feedback/response', { method: 'POST', cookie: adminCookie, body })).status, 404)
    assert.equal((await api('/api/feedback/response', { method: 'POST', cookie: memberCookie, body: { ...body, messageId: saved.messages.find(message => message.role === 'user').id } })).status, 404)
  })
  await check('Unsupported current topic abstains without stale references and retains MedicalDisclaimer', async () => {
    const requestStartedAt = new Date()
    const response = await api('/api/chat', { method: 'POST', cookie: memberCookie, body: {
      messages: [{ role: 'user', content: 'I have a headache.' }, { role: 'assistant', content: answer }, { role: 'user', content: 'Now I want information about knee joint pain.' }],
      specialtyId: 'health_consultation', lang: 'en', sessionMemoryPaused: true,
    } })
    assert.equal(response.status, 200)
    const text = await response.text()
    assert.ok(text.includes('No relevant reviewed source was retrieved'))
    assert.ok(text.includes(MEDICAL_DISCLAIMERS.en))
    assert.ok(!text.includes('nhs.uk'))

    const switched = await api('/api/chat', { method: 'POST', cookie: memberCookie, body: {
      messages: [
        { role: 'user', content: 'T\u00f4i b\u1ecb \u0111au \u0111\u1ea7u.' },
        { role: 'assistant', content: 'Tri\u1ec7u ch\u1ee9ng b\u1eaft \u0111\u1ea7u t\u1eeb khi n\u00e0o?' },
        { role: 'user', content: 'T\u00f4i mu\u1ed1n h\u1ecfi v\u1ec1 dinh d\u01b0\u1ee1ng thay v\u00ec \u0111au \u0111\u1ea7u.' },
      ],
      specialtyId: 'health_consultation', lang: 'vi', sessionMemoryPaused: true,
    } })
    assert.equal(switched.status, 200)
    const rawSwitchedText = await switched.text()
    const switchedStatusTrace = [...rawSwitchedText.matchAll(/__STATUS__:([a-z_]+)/g)].map(match => match[1]).join(',')
    const switchedText = rawSwitchedText.replace(/__STATUS__:[^\n]+\n/g, '')
    const backendError = await SystemLogModel.findOne({
      type: 'error', 'meta.userId': member.id, createdAt: { $gte: requestStartedAt },
    }).sort({ createdAt: -1 }).lean()
    assert.ok(switchedText.includes(MEDICAL_DISCLAIMERS.vi),
        `topic-switch reply omitted disclaimer; statusTrace=${switchedStatusTrace || 'none'}; responseLength=${rawSwitchedText.length}; hasErrorMarker=${rawSwitchedText.includes('__ERROR__')}; backendErrorKind=${backendError?.meta?.errorKind || 'unclassified'}`)
    assert.ok(!switchedText.includes('https://www.nhs.uk/symptoms/headaches/'))
    assert.ok(!switchedText.includes('Tri\u1ec7u ch\u1ee9ng b\u1eaft \u0111\u1ea7u t\u1eeb khi n\u00e0o'))
  })
  await check('Observed AI evaluation matches actual MongoDB logs without claiming clinical accuracy', async () => {
    const response = await api('/api/admin/ai-evaluation', { cookie: adminCookie })
    assert.equal(response.status, 200)
    const { evaluation } = await response.json()
    assert.equal(evaluation.scope, 'observed_operations_only')
    assert.equal(evaluation.clinicallyValidated, false)
    assert.ok(evaluation.requests >= 3)
    assert.ok(evaluation.withSources >= 1)
    assert.ok(evaluation.withoutSources >= 1)
    assert.equal(evaluation.abstentions, 0)
    assert.ok(evaluation.ratings.notHelpful >= 1)
    assert.equal('accuracy' in evaluation, false)
    assert.equal('diseaseProbability' in evaluation, false)
  })
  await check('Memory defaults to opt-out; owner CRUD, encrypted export and access isolation persist through MongoDB', async () => {
    const defaultsResponse = await api('/api/memories/settings', { cookie: memberCookie })
    assert.equal(defaultsResponse.status, 200)
    const defaults = await defaultsResponse.json()
    assert.equal(defaults.settings.memoryEnabled, false)
    assert.equal(defaults.settings.autoExtractionEnabled, false)
    assert.equal(defaults.settings.consentVersion, undefined)
    assert.equal(await UserMemoryModel.countDocuments({ userId: member.id }), 0)
    const unauthenticated = await api('/api/memories')
    assert.equal(unauthenticated.status, 401)
    await runMemoryExtractionPass({ userId: member.id, conversationId, messages: [{ role: 'user', content: 'I have a test-only allergy.' }] })
    assert.equal(await UserMemoryModel.countDocuments({ userId: member.id }), 0)

    const content = 'Synthetic integration-only memory entry.'
    const added = await api('/api/memories', { method: 'POST', cookie: memberCookie, body: { category: 'other', content, confirmedByUser: true } })
    assert.equal(added.status, 201)
    const createdMemory = (await added.json()).memory
    let stored = await UserMemoryModel.findOne({ id: createdMemory.id, userId: member.id }).lean()
    assert.ok(stored)
    assert.notEqual(stored.content, content)
    assert.equal(decryptText(stored.content), content)

    const editedContent = 'Synthetic integration-only memory entry, edited.'
    const edited = await api('/api/memories/' + encodeURIComponent(createdMemory.id), { method: 'PATCH', cookie: memberCookie, body: { content: editedContent, confirmedByUser: true } })
    assert.equal(edited.status, 200)
    assert.equal((await edited.json()).memory.content, editedContent)
    const locked = await api('/api/memories/' + encodeURIComponent(createdMemory.id), { method: 'PATCH', cookie: memberCookie, body: { isLocked: true } })
    assert.equal(locked.status, 200)
    assert.equal((await locked.json()).memory.isLocked, true)
    const unlocked = await api('/api/memories/' + encodeURIComponent(createdMemory.id), { method: 'PATCH', cookie: memberCookie, body: { isLocked: false } })
    assert.equal(unlocked.status, 200)
    assert.equal((await unlocked.json()).memory.isLocked, false)

    const adminList = await (await api('/api/memories', { cookie: adminCookie })).json()
    assert.ok(!adminList.memories.some(item => item.id === createdMemory.id || item.content === editedContent))
    assert.equal((await api('/api/memories/' + encodeURIComponent(createdMemory.id), { method: 'DELETE', cookie: adminCookie })).status, 404)
    const exportResponse = await api('/api/memories/export?format=json', { cookie: memberCookie })
    assert.equal(exportResponse.status, 200)
    const exportData = await exportResponse.json()
    assert.equal(exportData.sensitiveData, true)
    assert.ok(exportData.memories.some(item => item.id === createdMemory.id && item.content === editedContent))
    assert.ok(exportData.medicalDisclaimer)

    assert.equal((await api('/api/memories/' + encodeURIComponent(createdMemory.id), { method: 'DELETE', cookie: memberCookie })).status, 200)
    assert.ok(!(await (await api('/api/memories/export?format=json', { cookie: memberCookie })).json()).memories.some(item => item.id === createdMemory.id))
    stored = await UserMemoryModel.findOne({ id: createdMemory.id, userId: member.id }).lean()
    assert.equal(stored, null)
  })
  await check('Real Ollama/RAG receives only relevant, confirmed owner memory; pause and other users exclude it', async () => {
    const created = await api('/api/memories', { method: 'POST', cookie: memberCookie, body: { category: 'allergy', content: 'I report a penicillin allergy', confirmedByUser: true } })
    assert.equal(created.status, 201)
    const memory = (await created.json()).memory
    assert.equal((await api('/api/memories/settings', { method: 'PATCH', cookie: memberCookie, body: { memoryEnabled: true, consent: true, autoRememberAllergies: true, autoExtractionEnabled: false } })).status, 200)
    const query = { messages: [{ role: 'user', content: 'I have a reported penicillin allergy. What should I ask my clinician about this allergy?' }], specialtyId: 'health_consultation', lang: 'en', sessionMemoryPaused: false }
    const result = await api('/api/chat', { method: 'POST', cookie: memberCookie, body: query })
    assert.equal(result.status, 200)
    const text = await result.text()
    const ids = JSON.parse(text.match(/__MEMORIES_USED__:(\[[^\n]*\])/)[1])
    assert.ok(ids.some(item => item.id === memory.id)); assert.ok(ids.every(item => !('content' in item)))
    assert.ok(text.includes(MEDICAL_DISCLAIMERS.en)); assert.ok(!text.includes('nhs.uk'))
    for (const [cookie, paused] of [[memberCookie, true], [adminCookie, false]]) {
      const response = await api('/api/chat', { method: 'POST', cookie, body: { ...query, sessionMemoryPaused: paused } })
      assert.equal(response.status, 200); assert.ok(!(await response.text()).includes('__MEMORIES_USED__:'))
    }
    const revoke = await api('/api/memories/settings', { method: 'PATCH', cookie: memberCookie, body: { memoryEnabled: false, autoExtractionEnabled: false, consent: false } })
    assert.equal(revoke.status, 200)
    const revokedSettings = await getUserMemorySettings(member.id)
    assert.equal(revokedSettings.memoryEnabled, false)
    assert.equal(revokedSettings.autoExtractionEnabled, false)
    assert.equal(revokedSettings.consentVersion, undefined)
    assert.equal(revokedSettings.consentedAt, undefined)
    assert.deepEqual(await getActiveMemoryContext(member.id, query.messages[0].content), { promptBlock: '', memoriesUsed: [] })
    assert.equal((await api('/api/memories/settings', { method: 'PATCH', cookie: memberCookie, body: { memoryEnabled: true } })).status, 400)
  })
  await check('Actual Ollama extraction stores only a pending exact user quote, deduplicates it and preserves locked reports', async () => {
    const quote = 'I have a latex allergy.'
    const locked = await UserMemoryModel.findOne({ userId: member.id, isLocked: true }).lean()
    assert.ok(locked)
    assert.equal((await api('/api/memories/settings', { method: 'PATCH', cookie: memberCookie, body: { memoryEnabled: true, consent: true, autoExtractionEnabled: true, autoRememberAllergies: true } })).status, 200)
    const input = { userId: member.id, conversationId, messages: [{ id: randomUUID(), role: 'user', content: quote }, { role: 'assistant', content: 'I have a shellfish allergy.' }] }
    await runMemoryExtractionPass(input)
    const proposed = await UserMemoryModel.find({ userId: member.id, source: 'conversation', status: 'pending' }).lean()
    assert.equal(proposed.length, 1); assert.equal(decryptText(proposed[0].content), quote)
    assert.equal(proposed[0].confirmationStatus, 'pending'); assert.equal(proposed[0].confidence, 0)
    await runMemoryExtractionPass(input)
    assert.equal(await UserMemoryModel.countDocuments({ userId: member.id, source: 'conversation', status: 'pending' }), 1)
    const unchanged = await UserMemoryModel.findOne({ id: locked.id }).lean()
    assert.equal(unchanged.content, locked.content); assert.equal(unchanged.version, locked.version); assert.equal(unchanged.isLocked, true)
    assert.equal((await api('/api/memories/settings', { method: 'PATCH', cookie: memberCookie, body: { memoryEnabled: false } })).status, 200)
  })
  await check('Profile, preferences and password changes persist while old credentials and sessions are rejected', async () => {
    const profile = await api('/api/account/profile', { method: 'PATCH', cookie: memberCookie, body: { name: 'Integration member updated', avatarStyle: 'teal' } })
    assert.equal(profile.status, 200)
    assert.equal((await profile.json()).user.name, 'Integration member updated')
    const preferences = await api('/api/account/preferences', { method: 'PATCH', cookie: memberCookie, body: { theme: 'dark', language: 'en', securityNotifications: false } })
    assert.equal(preferences.status, 200)
    const savedPreferences = await api('/api/account/preferences', { cookie: memberCookie })
    const persistedPreferences = (await savedPreferences.json()).preferences
    assert.equal(persistedPreferences.theme, 'dark')
    assert.equal(persistedPreferences.language, 'en')
    assert.equal(persistedPreferences.securityNotifications, false)
    assert.equal((await api('/api/account/preferences', { method: 'PATCH', cookie: memberCookie, body: { role: 'admin' } })).status, 400)

    const before = await UserModel.findOne({ id: member.id }).lean()
    const badPassword = await api('/api/account/password', { method: 'PATCH', cookie: memberCookie, body: { oldPassword: password, newPassword: 'weak' } })
    assert.equal(badPassword.status, 400)
    assert.equal((await UserModel.findOne({ id: member.id }).lean()).passwordHash, before.passwordHash)

    const newPassword = 'Integration-New-Password-' + randomBytes(9).toString('hex') + '!'
    const changed = await api('/api/account/password', { method: 'PATCH', cookie: memberCookie, body: { oldPassword: password, newPassword } })
    assert.equal(changed.status, 200)
    const issuedCookie = changed.headers.getSetCookie()[0]?.split(';')[0]
    assert.ok(issuedCookie)
    assert.equal((await api('/api/auth/me', { cookie: memberCookie })).status, 401)
    const oldCredential = await api('/api/auth/signin', { method: 'POST', body: { username: member.username, password } })
    assert.equal(oldCredential.status, 401)
    const newCredential = await api('/api/auth/signin', { method: 'POST', body: { username: member.username, password: newPassword } })
    assert.equal(newCredential.status, 200)
    memberCookie = newCredential.headers.getSetCookie()[0]?.split(';')[0]
    assert.ok(memberCookie)
    password = newPassword
  })
  await check('Sign-out revokes the previously issued real session cookie', async () => {
    assert.equal((await api('/api/auth/signout', { method: 'POST', cookie: memberCookie })).status, 204)
    assert.equal((await api('/api/auth/me', { cookie: memberCookie })).status, 401)
    const payload = verifySessionToken(memberCookie.slice(memberCookie.indexOf('=') + 1))
    clearAuthCache()
    assert.equal(await isSessionRevoked(payload.jti), true)
  })
} catch {
  if (!results.some(result => result.status === 'FAIL')) {
    results.push({ name: 'Integration setup or cleanup', status: 'FAIL', reason: 'SetupError' })
    console.log('FAIL Integration setup (sensitive details omitted).')
  }
  process.exitCode = 1
} finally {
  password = ''
  if (mongoose.connection.readyState === 1) {
    await ConversationModel.deleteMany({ userId: { $in: createdIds } })
    await PaymentModel.deleteMany({ userId: { $in: createdIds } })
    await FeedbackModel.deleteMany({ userId: { $in: createdIds } })
    await SystemLogModel.deleteMany({ 'meta.userId': { $in: createdIds } })
    await UserModel.deleteMany({ id: { $in: createdIds } })
    await AuthSessionModel.deleteMany({ userId: { $in: createdIds } })
  }
  await mongoose.disconnect()
  backendProcess?.kill()
  console.log(JSON.stringify({ scope: 'Real local HTTP, MongoDB and Ollama. Temporary test accounts only; cleaned up.',
    passed: results.filter(r => r.status === 'PASS').length, failed: results.filter(r => r.status === 'FAIL').length,
    completed: results.length === 24 && results.every(r => r.status === 'PASS'), results }))
}
