// API E2E: real Express, MongoDB and loopback SMTP delivery. External Google,
// Facebook and Turnstile responses are explicitly simulated fixtures.
import 'dotenv/config'
import net from 'node:net'
import { randomBytes, randomUUID, createHash, createHmac } from 'node:crypto'
import assert from 'node:assert/strict'

if (!/^\/healora_test_[a-f0-9]{20}$/.test(new URL(process.env.MONGODB_URI || 'mongodb://localhost/unsafe').pathname)) throw new Error('Run through the isolated test wrapper; application databases are forbidden.')

process.env.NODE_ENV = 'test'
process.env.JWT_SECRET = randomBytes(48).toString('hex')
process.env.OTP_SECRET = randomBytes(48).toString('hex')
process.env.TURNSTILE_SITE_KEY = '1x00000000000000000000AA'
process.env.TURNSTILE_SECRET_KEY = '1x0000000000000000000000000000000AA'
process.env.TURNSTILE_ALLOWED_HOSTNAMES = 'localhost'
process.env.GOOGLE_CLIENT_ID = 'fixture-google-client-not-live'
process.env.FACEBOOK_APP_ID = 'fixture-facebook-app-not-live'
process.env.FACEBOOK_APP_SECRET = randomBytes(32).toString('hex')
process.env.FACEBOOK_GRAPH_VERSION = 'v25.0'

const mail = new Map(), mailBranding = new Map(), sockets = new Set()
let smtpFail = false
const smtp = net.createServer(socket => {
  sockets.add(socket); socket.on('close', () => sockets.delete(socket))
  if (smtpFail) { socket.end('421 Local test SMTP unavailable\r\n'); return }
  socket.write('220 localhost HEALORA integration SMTP\r\n')
  let buffer = '', data = false, contents = '', recipient = '', auth = false
  socket.on('data', bytes => {
    buffer += bytes.toString('utf8')
    while (buffer.includes('\r\n')) {
      const index = buffer.indexOf('\r\n'), line = buffer.slice(0, index); buffer = buffer.slice(index + 2)
      if (data) {
        if (line === '.') {
          data = false
          const [head, ...body] = contents.split('\r\n\r\n')
          const text = /Content-Transfer-Encoding: base64/i.test(head) ? Buffer.from(body.join('\r\n\r\n'), 'base64').toString('utf8') : body.join('\r\n\r\n')
          const code = text.match(/\b\d{6}\b/)?.[0]
          if (code) mail.set(recipient.toLowerCase(), code)
          mailBranding.set(recipient.toLowerCase(), contents.includes('Content-ID: <healora-approved-brand>') && /Content-Type: image\/png/i.test(contents))
          socket.write('250 Message accepted by LOCAL TEST CAPTURE\r\n'); contents = ''
        } else contents += line + '\r\n'
      } else if (/^EHLO|^HELO/i.test(line)) socket.write('250-localhost\r\n250 AUTH PLAIN LOGIN\r\n')
      else if (/^AUTH PLAIN/i.test(line)) socket.write('235 Authenticated\r\n')
      else if (/^AUTH LOGIN/i.test(line)) { auth = true; socket.write('334 VXNlcm5hbWU6\r\n') }
      else if (auth) { auth = false; socket.write('235 Authenticated\r\n') }
      else if (/^MAIL FROM/i.test(line)) socket.write('250 OK\r\n')
      else if (/^RCPT TO/i.test(line)) { recipient = line.match(/<([^>]+)>/)?.[1] || ''; socket.write('250 OK\r\n') }
      else if (/^DATA/i.test(line)) { data = true; socket.write('354 End with dot\r\n') }
      else if (/^QUIT/i.test(line)) socket.end('221 Bye\r\n')
      else socket.write('250 OK\r\n')
    }
  })
})
await new Promise(resolve => smtp.listen(0, '127.0.0.1', resolve))
Object.assign(process.env, { SMTP_HOST: '127.0.0.1', SMTP_PORT: String(smtp.address().port), SMTP_SECURE: 'false',
  SMTP_USER: 'local-fixture', SMTP_PASS: randomBytes(18).toString('hex'), SMTP_FROM: 'HEALORA Test <local@example.invalid>' })

const mongoose = (await import('mongoose')).default
const express = (await import('express')).default
const cookieParser = (await import('cookie-parser')).default
const supertest = (await import('supertest')).default
const { OAuth2Client } = await import('google-auth-library')
const { env } = await import('../src/config/env.js')
const { UserModel, ensureUserIndexes } = await import('../src/db/user.model.js')
const { AuthSessionModel } = await import('../src/db/auth_session.model.js')
const { AuthChallengeModel, AuthRiskModel } = await import('../src/db/auth_challenge.model.js')
const { EmailVerificationModel } = await import('../src/db/email_verification.model.js')
const { MobileRefreshTokenModel } = await import('../src/db/mobile_refresh_token.model.js')
const { createDevelopmentAccount } = await import('../src/services/auth/devAccounts.js')
const { hashOtp } = await import('../src/services/emailVerification.service.js')
const { issueMobileTokens } = await import('../src/services/mobileToken.service.js')
const { verifyMobileRefreshToken } = await import('../src/utils/jwt.js')
const { default: authRouter } = await import('../src/routes/auth.routes.js')
const { default: accountRouter } = await import('../src/routes/account.routes.js')
const { default: adminRouter } = await import('../src/routes/admin.routes.js')
const { errorHandler } = await import('../src/middleware/errorHandler.js')
const { requestSecurity } = await import('../src/middleware/requestSecurity.js')
const app = express()
app.use(requestSecurity(env.clientOrigin)); app.use(express.json()); app.use(cookieParser())
app.use('/api/auth', authRouter); app.use('/api/account', accountRouter); app.use('/api/admin', adminRouter); app.use(errorHandler)
if (process.env.HEALORA_TEST_V65 === '1') {
  // Insert additional real routers before the final error handler.
  app._router.stack.pop()
  app.use('/api/memories', (await import('../src/routes/memories.routes.js')).default)
  app.use('/api/feedback', (await import('../src/routes/feedback.routes.js')).default)
  app.use(errorHandler)
}
const agent = () => supertest.agent(app)
const run = randomBytes(6).toString('hex'), createdIds = [], emails = [], challenges = []
const originalFetch = globalThis.fetch, originalGoogle = OAuth2Client.prototype.verifyIdToken
const googleTokens = new Map(), captchaTokens = []
let captchaAction = 'signup', facebookSubject = String(BigInt('0x' + randomBytes(8).toString('hex'))), captchaCount = 0
globalThis.fetch = async (url, options) => {
  if (String(url).startsWith('https://challenges.cloudflare.com/turnstile/')) {
    const { response: token } = JSON.parse(options.body)
    return { ok: true, json: async () => ({ success: token !== 'INVALID', hostname: 'localhost', action: captchaAction, challenge_ts: new Date().toISOString() }) }
  }
  if (String(url).includes('graph.facebook.com')) {
    return { ok: true, json: async () => String(url).includes('/debug_token')
      ? { data: { is_valid: !String(url).includes('INVALID'), type: 'USER', app_id: env.facebookAppId, user_id: facebookSubject, expires_at: Date.now() / 1000 + 300 } }
      : { id: facebookSubject, name: 'Local simulated Facebook identity' } }
  }
  return originalFetch(url, options)
}
OAuth2Client.prototype.verifyIdToken = async ({ idToken }) => {
  const claims = googleTokens.get(idToken)
  if (!claims) throw new Error('Simulated signature rejection')
  return { getPayload: () => claims }
}
const captcha = action => { captchaAction = action; const token = `XXXX.DUMMY.TOKEN.XXXX-${run}-${++captchaCount}`; captchaTokens.push(token); return token }
const password = () => randomBytes(24).toString('base64url')
let currentPassword = password(), user, admin, signup, signedIn, adminAgent
const results = []
async function check(name, fn) {
  try { await fn(); results.push({ name, status: 'PASS' }); console.log(`PASS ${name}`) }
  catch (error) {
    results.push({ name, status: 'FAIL' })
    const frame = error.stack?.split('\n').find(line => /verify-(?:auth-v62|v65-cases)\.mjs:\d+:\d+/.test(line))?.trim() || ''
    const numbers = typeof error.actual === 'number' && typeof error.expected === 'number' ? ` actual=${error.actual} expected=${error.expected}` : ''
    console.log(`FAIL ${name}${numbers} ${frame} (secrets and OTP values omitted)`); throw new Error('Check failed')
  }
}
function registration(tag) {
  const email = `${tag}-${run}@example.invalid`; emails.push(email)
  return { email, username: `v62_${tag}_${run}`, name: 'Local authentication test', password: currentPassword,
    termsConsent: true, privacyConsent: true, captchaToken: captcha('signup') }
}
const mailKey = (email, purpose) => createHmac('sha256', env.jwtSecret).update(`otp-send:${purpose}:${email}`).digest('hex')
async function expireCooldown(email, purpose) {
  await AuthRiskModel.updateOne({ key: mailKey(email, purpose) }, { $set: { expiresAt: new Date(Date.now() - 61000) } })
}
async function googleChallenge(client, purpose, subject, email) {
  const response = await client.get(`/api/auth/oauth/challenge?provider=google&purpose=${purpose}`)
  assert.equal(response.status, 200)
  const nonce = response.body.nonce; challenges.push(nonce)
  const credential = randomUUID()
  googleTokens.set(credential, { iss: 'https://accounts.google.com', aud: env.googleClientId, sub: subject, email,
    email_verified: true, exp: Math.floor(Date.now() / 1000) + 300, nonce })
  return { credential, nonce, role: 'admin', termsConsent: true, privacyConsent: true }
}

try {
  await mongoose.connect(env.mongodbUri, { serverSelectionTimeoutMS: 8000 })
  await Promise.all([ensureUserIndexes(), AuthSessionModel.init(), AuthChallengeModel.init(), AuthRiskModel.init(), EmailVerificationModel.init()])
  await check('Explicit local development signup creates an unverified user, then username and email login work without SMTP or CAPTCHA', async () => {
    env.devLocalSignupWithoutVerification = true
    const local = registration('localdev')
    delete local.captchaToken
    const client = agent()
    const created = await client.post('/api/auth/signup').send({ ...local, role: 'admin' })
    assert.equal(created.status, 201)
    assert.equal(created.body.mode, 'development_unverified')
    assert.equal(created.body.emailVerified, false)
    assert.equal(created.headers['set-cookie'], undefined)
    const stored = await UserModel.findOne({ email: local.email }).lean()
    assert.ok(stored)
    assert.equal(stored.emailVerified, false)
    assert.equal(stored.role, 'user')
    assert.notEqual(stored.passwordHash, local.password)
    const byUsername = await agent().post('/api/auth/signin').send({ username: local.username, password: local.password })
    assert.equal(byUsername.status, 200)
    assert.equal(byUsername.body.user.emailVerified, false)
    assert.equal(byUsername.body.user.role, 'user')
    const byEmail = await client.post('/api/auth/signin').send({ email: local.email, password: local.password })
    assert.equal(byEmail.status, 200)
    assert.equal(byEmail.body.user.emailVerified, false)
    env.devLocalSignupWithoutVerification = false
  })
  await check('Signup delivers a real six-digit OTP to loopback SMTP; no account before verification', async () => {
    signup = registration('new'); signedIn = agent()
    const response = await signedIn.post('/api/auth/signup').send(signup)
    assert.equal(response.status, 202); assert.equal(response.body.expiresIn, 300)
    assert.match(mail.get(signup.email), /^\d{6}$/)
    assert.equal(mailBranding.get(signup.email), true, 'SMTP message must include the approved logo CID attachment')
    assert.equal(await UserModel.exists({ email: signup.email }), null)
    const pending = await EmailVerificationModel.findOne({ email: signup.email }).lean()
    assert.notEqual(pending.codeHash, mail.get(signup.email))
    assert.equal(pending.expiresAt - pending.lastSentAt, 300000)
    assert.equal(pending.codeHash, hashOtp(signup.email, 'signup', pending.challengeId, mail.get(signup.email)))
  })
  await check('Wrong OTP and rapid resend are rejected', async () => {
    const wrong = mail.get(signup.email) === '000000' ? '000001' : '000000'
    assert.equal((await signedIn.post('/api/auth/signup/verify').send({ email: signup.email, code: wrong })).status, 400)
    assert.equal((await signedIn.post('/api/auth/signup/resend').send({ email: signup.email, captchaToken: captcha('signup_resend') })).status, 429)
  })
  await check('Correct OTP activates role=user, then username/email sign-in opens a session; replay and role injection fail', async () => {
    const code = mail.get(signup.email)
    const response = await signedIn.post('/api/auth/signup/verify').send({ email: signup.email, code, role: 'admin' })
    assert.equal(response.status, 201); assert.equal(response.body.user, undefined)
    assert.equal(response.headers['set-cookie'], undefined)
    const usernameLogin = await agent().post('/api/auth/signin').send({ username: signup.username.toUpperCase(), password: currentPassword })
    assert.equal(usernameLogin.status, 200); assert.equal(usernameLogin.body.user.role, 'user')
    const emailLogin = await signedIn.post('/api/auth/signin').send({ email: signup.email, password: currentPassword })
    assert.equal(emailLogin.status, 200); user = emailLogin.body.user; createdIds.push(user.id)
    assert.equal(user.role, 'user'); assert.equal(user.emailVerified, true)
    assert.equal((await signedIn.post('/api/auth/signup/verify').send({ email: signup.email, code })).status, 400)
  })
  await check('Username/email duplicates and weak passwords are handled without mailbox enumeration', async () => {
    const duplicate = { ...registration('dup'), username: signup.username }
    assert.equal((await agent().post('/api/auth/signup').send(duplicate)).status, 409)
    await expireCooldown(signup.email, 'signup')
    assert.equal((await agent().post('/api/auth/signup').send({ ...registration('email'), email: signup.email })).status, 202)
    assert.equal((await agent().post('/api/auth/signup').send({ ...registration('weak'), password: '123456' })).status, 400)
  })
  await check('Concurrent registrations cannot claim the same normalized username', async () => {
    const left = registration('sameleft'), right = registration('sameright')
    left.username = right.username = `race_${run}`
    assert.deepEqual((await Promise.all([left, right].map(data => agent().post('/api/auth/signup').send(data)))).map(r => r.status), [202, 202])
    const verified = await Promise.all([left, right].map(data => agent().post('/api/auth/signup/verify').send({ email: data.email, code: mail.get(data.email) })))
    assert.deepEqual(verified.map(r => r.status).sort(), [201, 409])
    assert.ok(verified.every(r => r.body.user === undefined && r.headers['set-cookie'] === undefined))
    const created = await UserModel.findOne({ usernameKey: `race_${run}` }).lean()
    assert.ok(created); assert.equal(created.role, 'user'); createdIds.push(created.id)
  })
  await check('CAPTCHA fake and replay tokens fail at real API/DB boundary (mocked Siteverify)', async () => {
    const payload = registration('bot'); payload.captchaToken = 'INVALID'
    assert.equal((await agent().post('/api/auth/signup').send(payload)).status, 400)
    payload.captchaToken = signup.captchaToken
    assert.equal((await agent().post('/api/auth/signup').send(payload)).status, 400)
  })
  await check('Expired OTP, five wrong attempts and concurrent correct-code replay are rejected', async () => {
    const data = registration('expiry')
    assert.equal((await agent().post('/api/auth/signup').send(data)).status, 202)
    await EmailVerificationModel.updateOne({ email: data.email }, { $set: { expiresAt: new Date(Date.now() - 1000) } })
    assert.equal((await agent().post('/api/auth/signup/verify').send({ email: data.email, code: mail.get(data.email) })).status, 400)
    const locked = registration('locked')
    assert.equal((await agent().post('/api/auth/signup').send(locked)).status, 202)
    const wrong = mail.get(locked.email) === '000000' ? '000001' : '000000'
    for (let i = 0; i < 5; i++) assert.equal((await agent().post('/api/auth/signup/verify').send({ email: locked.email, code: wrong })).status, 400)
    assert.equal((await agent().post('/api/auth/signup/verify').send({ email: locked.email, code: mail.get(locked.email) })).status, 400)
    const race = registration('race')
    assert.equal((await agent().post('/api/auth/signup').send(race)).status, 202)
    const responses = await Promise.all([0, 1].map(() => agent().post('/api/auth/signup/verify').send({ email: race.email, code: mail.get(race.email) })))
    assert.deepEqual(responses.map(r => r.status).sort(), [201, 400])
    assert.ok(responses.every(r => r.body.user === undefined && r.headers['set-cookie'] === undefined))
    const created = await UserModel.findOne({ email: race.email }).lean()
    assert.ok(created); assert.equal(created.role, 'user'); createdIds.push(created.id)
  })
  await check('Resend replaces the OTP; old code is unusable', async () => {
    const data = registration('resend')
    assert.equal((await agent().post('/api/auth/signup').send(data)).status, 202)
    const old = mail.get(data.email)
    await EmailVerificationModel.updateOne({ email: data.email }, { $set: { lastSentAt: new Date(Date.now() - 61000) } })
    await expireCooldown(data.email, 'signup')
    assert.equal((await agent().post('/api/auth/signup/resend').send({ email: data.email, captchaToken: captcha('signup_resend') })).status, 202)
    const pending = await EmailVerificationModel.findOne({ email: data.email }).lean()
    assert.notEqual(pending.codeHash, hashOtp(data.email, 'signup', pending.challengeId, old))
  })
  await check('SMTP outage returns unavailable and leaves no usable OTP', async () => {
    smtpFail = true
    const data = registration('smtpdown')
    const response = await agent().post('/api/auth/signup').send(data)
    smtpFail = false
    assert.equal(response.status, 503)
    assert.equal(await EmailVerificationModel.exists({ email: data.email }), null)
  })
  await check('Unknown and existing reset mailboxes have identical responses and resend cooldowns', async () => {
    const unknown = `unknown-${run}@example.invalid`; emails.push(unknown)
    const known = await agent().post('/api/auth/password-reset/request').send({ email: signup.email, captchaToken: captcha('password_reset') })
    const absent = await agent().post('/api/auth/password-reset/request').send({ email: unknown, captchaToken: captcha('password_reset') })
    assert.equal(known.status, 202); assert.equal(absent.status, 202); assert.deepEqual(known.body, absent.body)
    for (const email of [signup.email, unknown]) assert.equal((await agent().post('/api/auth/password-reset/request').send({ email, captchaToken: captcha('password_reset') })).status, 429)
  })
  await check('Username/email sign-in, Admin API denial and risk-triggered CAPTCHA', async () => {
    assert.equal((await agent().post('/api/auth/signin').send({ username: signup.username.toUpperCase(), password: currentPassword })).status, 200)
    assert.equal((await signedIn.get('/api/admin/users')).status, 403)
    const client = agent()
    for (let i = 0; i < 3; i++) assert.equal((await client.post('/api/auth/signin').send({ email: signup.email, password: 'wrong-but-valid-length' })).status, 401)
    assert.equal((await client.post('/api/auth/signin').send({ email: signup.email, password: currentPassword })).status, 400)
    assert.equal((await client.post('/api/auth/signin').send({ email: signup.email, password: currentPassword, captchaToken: captcha('signin') })).status, 200)
  })
  await check('OAuth email collision cannot take over an existing account (simulated Google)', async () => {
    const client = agent(), body = await googleChallenge(client, 'signin', `sub-${run}`, signup.email)
    assert.equal((await client.post('/api/auth/google').send(body)).status, 409)
    assert.equal((await client.get('/api/auth/me')).status, 401)
    assert.equal((await UserModel.findOne({ id: user.id }).lean()).googleSub, undefined)
  })
  await check('Explicit Google link preserves role; nonce replay is rejected (simulated Google)', async () => {
    const body = await googleChallenge(signedIn, 'link', `sub-${run}`, signup.email)
    const response = await signedIn.post('/api/auth/identities/google').send(body)
    assert.equal(response.status, 200); assert.equal(response.body.user.role, 'user')
    assert.equal((await signedIn.post('/api/auth/identities/google').send(body)).status, 401)
    assert.equal((await signedIn.delete('/api/auth/identities/google')).status, 200)
  })
  await check('Facebook without email creates a provider-ID account; last login method cannot be removed (simulated Facebook)', async () => {
    const client = agent()
    const challenge = await client.get('/api/auth/oauth/challenge?provider=facebook&purpose=signin')
    challenges.push(challenge.body.nonce)
    const response = await client.post('/api/auth/facebook').send({ accessToken: 'fixture-facebook-token', nonce: challenge.body.nonce, termsConsent: true, privacyConsent: true, role: 'admin', captchaToken: captcha('signup') })
    assert.equal(response.status, 200); createdIds.push(response.body.user.id)
    assert.equal(response.body.user.role, 'user'); assert.equal(response.body.user.email, undefined)
    assert.equal((await client.delete('/api/auth/identities/facebook')).status, 409)
  })
  await check('Password reset revokes old web/mobile sessions, consumes OTP once and preserves Admin role', async () => {
    admin = await createDevelopmentAccount({ username: `v62_admin_${run}`, email: `admin-${run}@example.invalid`, role: 'admin', password: currentPassword })
    // This isolated fixture represents an admin whose mailbox ownership was verified;
    // unverified development accounts are intentionally excluded from recovery.
    await UserModel.updateOne({ id: admin.id }, { $set: { emailVerified: true } })
    createdIds.push(admin.id); emails.push(admin.email); adminAgent = agent()
    assert.equal((await adminAgent.post('/api/auth/signin').send({ username: admin.username, password: currentPassword })).status, 200)
    const mobile = await agent().post('/api/auth/signin').send({ username: admin.username, password: currentPassword, client: 'mobile' })
    assert.equal(mobile.status, 200)
    const oldVersion = verifyMobileRefreshToken(mobile.body.tokens.refreshToken).authVersion
    assert.equal((await agent().post('/api/auth/password-reset/request').send({ email: admin.email, captchaToken: captcha('password_reset') })).status, 202)
    const next = password(), code = mail.get(admin.email)
    assert.equal((await agent().post('/api/auth/password-reset/confirm').send({ email: admin.email, code, password: next, role: 'user' })).status, 200)
    assert.equal((await adminAgent.get('/api/auth/me')).status, 401)
    assert.equal((await agent().get('/api/auth/me').set('Authorization', `Bearer ${mobile.body.tokens.accessToken}`)).status, 401)
    assert.equal((await agent().post('/api/auth/mobile/refresh').send({ refreshToken: mobile.body.tokens.refreshToken })).status, 401)
    await assert.rejects(issueMobileTokens(admin.id, oldVersion), error => error.status === 401)
    assert.equal((await agent().post('/api/auth/password-reset/confirm').send({ email: admin.email, code, password: password() })).status, 400)
    const login = await adminAgent.post('/api/auth/signin').send({ email: admin.email, password: next })
    assert.equal(login.status, 200); assert.equal(login.body.user.role, 'admin')
    currentPassword = next
  })
  await check('Password change, session management and sign-out revoke real credentials', async () => {
    const second = agent()
    assert.equal((await second.post('/api/auth/signin').send({ username: admin.username, password: currentPassword })).status, 200)
    const sessions = await adminAgent.get('/api/auth/sessions')
    assert.equal(sessions.status, 200)
    const other = sessions.body.sessions.find(session => !session.current)
    assert.ok(other)
    assert.equal((await adminAgent.delete(`/api/auth/sessions/${other.id}`)).status, 204)
    assert.equal((await second.get('/api/auth/me')).status, 401)
    assert.equal((await adminAgent.patch('/api/account/password').send({ oldPassword: currentPassword, newPassword: password() })).status, 200)
    assert.equal((await adminAgent.post('/api/auth/signout')).status, 204)
    assert.equal((await adminAgent.get('/api/auth/me')).status, 401)
  })
  await check('API config/account responses do not expose service secrets, hashes or OAuth subjects', async () => {
    const cfg = await agent().get('/api/auth/config')
    for (const value of [process.env.OTP_SECRET, env.facebookAppSecret, env.turnstileSecret, env.smtpPass]) assert.ok(!JSON.stringify(cfg.body).includes(value))
    const client = agent()
    assert.equal((await client.post('/api/auth/signin').send({ email: signup.email, password: signup.password })).status, 200)
    const response = await client.get('/api/auth/me')
    for (const field of ['passwordHash', 'googleSub', 'facebookId', 'billingToken', 'billingDetails']) assert.ok(!(field in response.body.user))
  })
  if (process.env.HEALORA_TEST_V65 === '1') {
    await (await import('./verify-v65-cases.mjs')).verifyV65({ app, agent, check, captcha, mail, googleChallenge, password, signup, signedIn, user, env })
  }
} catch { process.exitCode = 1 }
finally {
  globalThis.fetch = originalFetch; OAuth2Client.prototype.verifyIdToken = originalGoogle
  smtpFail = false
  if (mongoose.connection.readyState === 1) {
    // Scope cleanup to this run, including accounts created before a failed assertion.
    const accounts = await UserModel.find({ $or: [{ id: { $in: createdIds } }, { email: { $in: emails } }] }).select('id').lean()
    const ids = accounts.map(account => account.id)
    await Promise.all([UserModel.deleteMany({ id: { $in: ids } }), AuthSessionModel.deleteMany({ userId: { $in: ids } }),
      MobileRefreshTokenModel.deleteMany({ userId: { $in: ids } }), EmailVerificationModel.deleteMany({ email: { $in: emails } }),
      AuthRiskModel.deleteMany({ key: { $in: emails.flatMap(email => ['signup', 'password_reset'].map(purpose => mailKey(email, purpose))) } }),
      AuthChallengeModel.deleteMany({ $or: [{ userId: { $in: ids } }, { digest: { $in: [...challenges, ...captchaTokens].map(value => createHash('sha256').update(value).digest('hex')) } }] })])
  }
  await mongoose.disconnect()
  for (const socket of sockets) socket.destroy()
  await new Promise(resolve => smtp.close(resolve))
  console.log(JSON.stringify({ scope: 'API E2E: real MongoDB + loopback SMTP; Google/Facebook/Siteverify are SIMULATED. Not browser or real-provider acceptance.',
    passed: results.filter(r => r.status === 'PASS').length, failed: results.filter(r => r.status === 'FAIL').length, results }))
}
