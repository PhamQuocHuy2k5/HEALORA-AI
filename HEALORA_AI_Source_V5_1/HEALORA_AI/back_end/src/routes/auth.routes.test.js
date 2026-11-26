import { describe, expect, it, vi, beforeEach } from 'vitest'

vi.mock('../config/env.js', () => ({
  env: {
    googleClientId: null,
    jwtSecret: 'test-secret',
    cookieSecure: false,
    devLocalSignupWithoutVerification: false,
  },
}))

vi.mock('../db/usersRepo.js', () => ({
  createUser: vi.fn(),
  findUserByEmail: vi.fn(),
  findUserByUsername: vi.fn(),
  findUserById: vi.fn(),
  updateUser: vi.fn(),
  toPublicUser: (u) => u,
}))

vi.mock('../services/googleAuthService.js', () => ({
  verifyGoogleCredential: vi.fn(),
}))

vi.mock('../services/emailVerification.service.js', () => ({
  issueEmailVerification: vi.fn(),
  verifyEmailCode: vi.fn(),
  assertEmailServiceAvailable: vi.fn(),
  resendSignupVerification: vi.fn(),
}))
vi.mock('../services/auth/captcha.js', () => ({ captchaConfigured: () => false, verifyCaptcha: vi.fn(),
  loginCaptchaRequired: vi.fn(async () => false), recordLoginOutcome: vi.fn(), reserveEmailAttempt: vi.fn() }))

vi.mock('../services/mobileToken.service.js', () => ({
  issueMobileTokens: vi.fn(),
  revokeMobileRefreshToken: vi.fn(),
  rotateMobileRefreshToken: vi.fn(),
}))

vi.mock('../utils/jwt.js', () => ({
  AUTH_COOKIE_NAME: 'medchat_token',
  signSessionToken: vi.fn(() => ({ token: 'signed.jwt.value', jti: 'mock-jti' })),
}))

vi.mock('../services/auth/authCache.js', () => ({
  storeSession: vi.fn(async () => true),
  revokeSession: vi.fn(async () => true),
  isSessionRevoked: vi.fn(async () => false),
}))

const { default: authRouter } = await import('./auth.routes.js')
const express = (await import('express')).default
const supertest = (await import('supertest')).default

function buildApp() {
  const app = express()
  app.use(express.json())
  app.use('/api/auth', authRouter)
  // Minimal error handler mirroring production middleware shape.
  app.use((err, _req, res, _next) => {
    res.status(err.status || 500).json({ error: err.message })
  })
  return app
}

describe('POST /api/auth/signup and password reset', () => {
  beforeEach(async () => { vi.clearAllMocks(); (await import('../config/env.js')).env.devLocalSignupWithoutVerification = false })

  it('sends an email verification request instead of creating an account immediately', async () => {
    const { findUserByEmail, createUser } = await import('../db/usersRepo.js')
    const { issueEmailVerification } = await import('../services/emailVerification.service.js')
    findUserByEmail.mockResolvedValue(null)

    const res = await supertest(buildApp())
      .post('/api/auth/signup')
      .send({ name: 'Test User', username: 'test_user', email: 'test@example.com', password: 'Stronger-fixture-123!', termsConsent: true, privacyConsent: true })

    expect(res.status).toBe(202)
    expect(issueEmailVerification).toHaveBeenCalledWith(
      'test@example.com',
      'signup',
      expect.objectContaining({ name: 'Test User', passwordHash: expect.any(String) }),
    )
    expect(createUser).not.toHaveBeenCalled()
  })

  it('advertises local unverified signup only when the development flag is enabled', async () => {
    const { env } = await import('../config/env.js')
    env.devLocalSignupWithoutVerification = true
    const res = await supertest(buildApp()).get('/api/auth/config')
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ signupAvailable: true, devLocalSignupWithoutVerification: true,
      captchaRequiredForSignup: false, emailOtpRequiredForSignup: false, emailVerificationAvailable: false })
    expect(res.body.turnstileSiteKey).toBeNull()
  })

  it('creates an unverified local development account without OTP or CAPTCHA and never grants a client-selected role', async () => {
    const { env } = await import('../config/env.js')
    const repo = await import('../db/usersRepo.js')
    const mail = await import('../services/emailVerification.service.js')
    const captcha = await import('../services/auth/captcha.js')
    env.devLocalSignupWithoutVerification = true
    repo.findUserByEmail.mockResolvedValue(null)
    repo.findUserByUsername.mockResolvedValue(null)
    repo.createUser.mockResolvedValue({ id: 'dev-user', role: 'user', emailVerified: false })

    const res = await supertest(buildApp()).post('/api/auth/signup').send({
      name: 'Dev User', username: 'Dev_User', email: 'dev@example.test', password: 'Strong-local-password-42!',
      termsConsent: true, privacyConsent: true, role: 'admin',
    })

    expect(res.status).toBe(201)
    expect(res.body.mode).toBe('development_unverified')
    expect(res.body.emailVerified).toBe(false)
    expect(res.headers['set-cookie']).toBeUndefined()
    expect(repo.createUser).toHaveBeenCalledWith(expect.objectContaining({
      name: 'Dev User', email: 'dev@example.test', username: 'Dev_User', provider: 'form',
      emailVerified: false, passwordHash: expect.any(String),
    }))
    expect(repo.createUser.mock.calls[0][0]).not.toHaveProperty('role')
    expect(mail.assertEmailServiceAvailable).not.toHaveBeenCalled()
    expect(mail.issueEmailVerification).not.toHaveBeenCalled()
    expect(captcha.verifyCaptcha).not.toHaveBeenCalled()
  })

  it('translates a concurrent unique-index conflict to a safe registration conflict', async () => {
    const { env } = await import('../config/env.js')
    const repo = await import('../db/usersRepo.js')
    env.devLocalSignupWithoutVerification = true
    repo.findUserByEmail.mockResolvedValue(null)
    repo.findUserByUsername.mockResolvedValue(null)
    repo.createUser.mockRejectedValue({ code: 11000 })

    const res = await supertest(buildApp()).post('/api/auth/signup').send({
      name: 'Dev User', username: 'Dev_User', email: 'dev@example.test', password: 'Strong-local-password-42!',
      termsConsent: true, privacyConsent: true,
    })

    expect(res.status).toBe(409)
  })

  it('activates an account after OTP verification without creating a login session', async () => {
    const { findUserByEmail, createUser } = await import('../db/usersRepo.js')
    const { verifyEmailCode } = await import('../services/emailVerification.service.js')
    findUserByEmail.mockResolvedValue(null)
    verifyEmailCode.mockResolvedValue({ pendingName: 'Test User', pendingPasswordHash: 'hashed-password' })
    createUser.mockResolvedValue({ id: 'u1', email: 'test@example.com' })

    const res = await supertest(buildApp())
      .post('/api/auth/signup/verify')
      .send({ email: 'test@example.com', code: '123456' })

    expect(res.status).toBe(201)
    expect(res.body.user).toBeUndefined()
    expect(res.headers['set-cookie']).toBeUndefined()
    expect(res.body.message).toMatch(/account activated.*sign in/i)
    expect(createUser).toHaveBeenCalledWith(expect.objectContaining({
      name: 'Test User', passwordHash: 'hashed-password', provider: 'form',
    }))
  })

  it('does not disclose whether a password-reset email belongs to an account', async () => {
    const { findUserByEmail } = await import('../db/usersRepo.js')
    const { issueEmailVerification } = await import('../services/emailVerification.service.js')
    findUserByEmail.mockResolvedValue(null)

    const res = await supertest(buildApp())
      .post('/api/auth/password-reset/request')
      .send({ email: 'unknown@example.com' })

    expect(res.status).toBe(202)
    expect(issueEmailVerification).not.toHaveBeenCalled()
  })

  it('uses the same password-reset response for OAuth accounts without exposing their provider', async () => {
    const { findUserByEmail } = await import('../db/usersRepo.js')
    const { issueEmailVerification } = await import('../services/emailVerification.service.js')
    findUserByEmail.mockResolvedValue({ id: 'google-user', provider: 'google', emailVerified: true })

    const res = await supertest(buildApp())
      .post('/api/auth/password-reset/request')
      .send({ email: 'google-user@gmail.com' })

    expect(res.status).toBe(202)
    expect(res.body.message).not.toMatch(/Google/i)
    expect(issueEmailVerification).toHaveBeenCalled()
  })

  it('does not send password-reset OTP to an unverified development email', async () => {
    const { findUserByEmail } = await import('../db/usersRepo.js')
    const { issueEmailVerification } = await import('../services/emailVerification.service.js')
    findUserByEmail.mockResolvedValue({ id: 'dev-user', emailVerified: false, status: 'active' })

    const res = await supertest(buildApp()).post('/api/auth/password-reset/request').send({ email: 'dev@example.test' })

    expect(res.status).toBe(202)
    expect(issueEmailVerification).not.toHaveBeenCalled()
  })
})

describe('POST /api/auth/google', () => {
  beforeEach(() => vi.clearAllMocks())

  it('rejects unverified credential flow when GOOGLE_CLIENT_ID is not configured', async () => {
    const app = buildApp()
    const res = await supertest(app)
      .post('/api/auth/google')
      .send({ email: 'admin@medchat247.ai', name: 'Attacker' })

    expect(res.status).toBe(503)
    expect(res.body.error).toMatch(/chưa được cấu hình/i)
  })

  it('does not call the unverified credential branch even when credential is provided', async () => {
    const { verifyGoogleCredential } = await import('../services/googleAuthService.js')
    const { findUserByEmail, createUser } = await import('../db/usersRepo.js')

    const app = buildApp()
    const res = await supertest(app)
      .post('/api/auth/google')
      .send({ credential: 'fake.token', email: 'admin@medchat247.ai' })

    expect(res.status).toBe(503)
    expect(verifyGoogleCredential).not.toHaveBeenCalled()
    expect(findUserByEmail).not.toHaveBeenCalled()
    expect(createUser).not.toHaveBeenCalled()
  })
})

describe('POST /api/auth/signin by username or legacy email', () => {
  beforeEach(async () => { vi.clearAllMocks(); (await import('../config/env.js')).env.devLocalSignupWithoutVerification = false })

  it.each([
    [{ identifier: ' DA2HP ' }, 'findUserByUsername', 'da2hp'],
    [{ username: 'nd1' }, 'findUserByUsername', 'nd1'],
    [{ email: ' Legacy@Example.com ' }, 'findUserByEmail', 'legacy@example.com'],
  ])('supports %j without trusting client role', async (identity, lookup, expected) => {
    const repo = await import('../db/usersRepo.js')
    const { hashPassword } = await import('../utils/passwordHash.js')
    const password = 'a-test-only-password'
    repo[lookup].mockResolvedValue({ id: 'signin-user', provider: 'form', role: 'user', passwordHash: await hashPassword(password) })
    const res = await supertest(buildApp()).post('/api/auth/signin').send({ ...identity, password, role: 'admin' })
    expect(res.status).toBe(200)
    expect(repo[lookup]).toHaveBeenCalledWith(expected)
    expect(res.body.user.role).toBe('user')
    expect(res.headers['set-cookie'][0]).toMatch(/HttpOnly/i)
  })
  it.each([{ identifier: { $ne: null }, password: 'abc' }, { username: 'nd1', password: {} },
    { identifier: 'nd1', password: 'x'.repeat(73) }, { identifier: 'bad@', password: 'abc' }])('rejects malformed credentials %j', async body => {
    const res = await supertest(buildApp()).post('/api/auth/signin').send(body)
    expect(res.status).toBe(400)
  })
  it('rejects wrong passwords', async () => {
    const repo = await import('../db/usersRepo.js')
    const { hashPassword } = await import('../utils/passwordHash.js')
    repo.findUserByUsername.mockResolvedValue({ id: 'u', provider: 'form', passwordHash: await hashPassword('correct-password') })
    const res = await supertest(buildApp()).post('/api/auth/signin').send({ username: 'ND1', password: 'wrong-password' })
    expect(res.status).toBe(401)
  })
  it('allows an unverified password account only when local development signup is explicitly enabled', async () => {
    const { env } = await import('../config/env.js')
    const repo = await import('../db/usersRepo.js')
    const { hashPassword } = await import('../utils/passwordHash.js')
    env.devLocalSignupWithoutVerification = true
    repo.findUserByUsername.mockResolvedValue({ id: 'dev-user', provider: 'form', role: 'user', emailVerified: false,
      passwordHash: await hashPassword('Strong-local-password-42!') })

    const res = await supertest(buildApp()).post('/api/auth/signin').send({ username: 'dev_user', password: 'Strong-local-password-42!' })

    expect(res.status).toBe(200)
    expect(res.body.user.emailVerified).toBe(false)
  })
  it('rejects an already registered username during signup', async () => {
    const repo = await import('../db/usersRepo.js')
    repo.findUserByEmail.mockResolvedValue(null)
    repo.findUserByUsername.mockResolvedValue({ id: 'existing' })
    const res = await supertest(buildApp()).post('/api/auth/signup').send({ username: 'ND1', email: 'new@example.com', name: 'New', password: 'Stronger-fixture-123!', termsConsent: true, privacyConsent: true })
    expect(res.status).toBe(409)
  })
})
