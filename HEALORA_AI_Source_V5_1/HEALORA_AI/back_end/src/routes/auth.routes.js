import { Router } from 'express'
import { asyncHandler } from '../utils/asyncHandler.js'
import { HttpError } from '../utils/httpError.js'
import { AUTH_COOKIE_NAME, verifySessionToken } from '../utils/jwt.js'
import { requireAuth, attachUserIfPresent, extractToken } from '../middleware/auth.js'
import {
  authSigninLimiter,
  authSignupLimiter,
  authEmailCodeLimiter,
  authGoogleLimiter,
  authGeneralLimiter,
} from '../middleware/rateLimiters.js'
import { env } from '../config/env.js'
import { DEFAULT_PLAN_ID } from '../config/plans.js'
import { verifyGoogleCredential } from '../services/googleAuthService.js'
import {
  createUser,
  findUserByEmail,
  findUserByUsername,
  findUserById,
  toPublicUser,
} from '../db/usersRepo.js'
import {
  issueMobileTokens,
  revokeMobileRefreshToken,
  rotateMobileRefreshToken,
} from '../services/mobileToken.service.js'
import { syncUserProStatus } from '../services/subscription.service.js'
import { issueEmailVerification, verifyEmailCode, assertEmailServiceAvailable, resendSignupVerification } from '../services/emailVerification.service.js'
import { revokeSession, revokeAllUserSessions } from '../services/auth/authCache.js'
import { hashPassword, verifyPassword, validateNewPassword } from '../utils/passwordHash.js'
import { normalizeUsername, normalizeEmail } from '../utils/accountValidation.js'
import { MobileRefreshTokenModel } from '../db/mobile_refresh_token.model.js'
import { captchaConfigured, verifyCaptcha, loginCaptchaRequired, recordLoginOutcome } from '../services/auth/captcha.js'
import { facebookConfigured, verifyFacebookCredential } from '../services/facebookAuthService.js'
import { createOAuthChallenge, consumeOAuthChallenge, oauthAccount, unlinkOAuthAccount, requireRecentAuthentication } from '../services/auth/oauthAccounts.js'
import { AuthSessionModel } from '../db/auth_session.model.js'
import { UserModel } from '../db/user.model.js'
import { recordAccountEvent } from '../services/auth/accountEvents.js'
import { reserveEmailAttempt } from '../services/auth/captcha.js'
import { randomBytes } from 'node:crypto'
import { accountEnabled, passwordLoginAllowed } from '../services/auth/accountState.js'
import { issueWebSession } from '../services/auth/webSession.js'
const dummyHash = hashPassword(randomBytes(24).toString('base64url'))

const router = Router()

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const isSecureCookie = env.cookieSecure
const COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: 'lax',
  secure: isSecureCookie,
  maxAge: 7 * 24 * 60 * 60 * 1000,
}

function isLoopbackRequest(req) {
  const address = req.socket?.remoteAddress?.replace(/^::ffff:/, '')
  return address === '127.0.0.1' || address === '::1'
}
function localDevelopmentSignupAllowed(req) {
  return env.devLocalSignupWithoutVerification === true && isLoopbackRequest(req)
}

function isMobileClient(req) {
  return req.body?.client === 'mobile'
}

async function sendAuthenticated(res, req, user, status = 200) {
  if (!accountEnabled(user)) throw new HttpError(401, 'Tên đăng nhập/email hoặc mật khẩu không chính xác.')
  if (isMobileClient(req)) {
    const tokens = await issueMobileTokens(user.id, user.authVersion ?? 0)
    return res.status(status).json({ user: toPublicUser(user), tokens })
  }
  await issueWebSession(res, req, user)
  return res.status(status).json({ user: toPublicUser(user) })
}

router.get(
  '/config',
  authGeneralLimiter,
  asyncHandler(async (_req, res) => {
    const emailVerificationAvailable = Boolean(env.smtpHost && env.smtpUser && env.smtpPass && env.smtpFrom && env.otpSecret?.length >= 32)
    const turnstileAvailable = captchaConfigured()
    const localDevelopmentSignup = localDevelopmentSignupAllowed(_req)
    res.json({
      googleClientId: env.googleClientId || null,
      facebookAppId: facebookConfigured() ? env.facebookAppId : null,
      facebookGraphVersion: facebookConfigured() ? env.facebookGraphVersion : null,
      turnstileSiteKey: turnstileAvailable ? env.turnstileSiteKey : null,
      captchaRequiredForSignup: !localDevelopmentSignup,
      emailOtpRequiredForSignup: !localDevelopmentSignup,
      devLocalSignupWithoutVerification: localDevelopmentSignup,
      signupAvailable: localDevelopmentSignup || (emailVerificationAvailable && turnstileAvailable),
      otpExpiresIn: 300, otpResendAfter: 60,
      emailVerificationAvailable,
    })
  }),
)

router.post(
  '/signup',
  authSignupLimiter,
  asyncHandler(async (req, res) => {
    const { name, email, username, password } = req.body ?? {}
    const trimmedName = typeof name === 'string' ? name.trim() : ''
    const trimmedEmail = normalizeEmail(email)
    const normalizedUsername = normalizeUsername(username)

    if (!trimmedName || trimmedName.length > 100) throw new HttpError(400, 'Vui long nhap ho ten (toi da 100 ky tu).')
    if (!EMAIL_RE.test(trimmedEmail)) throw new HttpError(400, 'Email khong hop le.')
    validateNewPassword(password)
    if (req.body.termsConsent !== true || req.body.privacyConsent !== true) throw new HttpError(400, 'Vui lòng đồng ý điều khoản và chính sách quyền riêng tư.')
    const localDevelopmentSignup = localDevelopmentSignupAllowed(req)
    if (!localDevelopmentSignup) {
      await verifyCaptcha(req.body.captchaToken, 'signup')
      assertEmailServiceAvailable()
    }
    if (normalizedUsername && await findUserByUsername(normalizedUsername.username)) {
      throw new HttpError(409, 'Tên đăng nhập đã được sử dụng.')
    }
    const existingEmail = await findUserByEmail(trimmedEmail)
    if (localDevelopmentSignup) {
      if (existingEmail) throw new HttpError(409, 'Email đã được sử dụng.')
      try {
        await createUser({
          name: trimmedName,
          email: trimmedEmail,
          username: normalizedUsername?.username,
          passwordHash: await hashPassword(password),
          provider: 'form',
          emailVerified: false,
          planId: DEFAULT_PLAN_ID,
          consent: { termsAt: new Date(), privacyAt: new Date(), version: 'v65' },
        })
      } catch (error) {
        if (error?.code === 11000) throw new HttpError(409, 'Email hoặc tên đăng nhập đã được sử dụng.')
        throw error
      }
      return res.status(201).json({
        mode: 'development_unverified',
        emailVerified: false,
        message: 'Tài khoản đã được tạo trong môi trường phát triển. Email chưa xác minh; hãy đăng nhập bằng username hoặc email. Khôi phục mật khẩu qua email chỉ khả dụng sau khi xác minh email.',
      })
    }

    await reserveEmailAttempt(trimmedEmail, 'signup')
    if (existingEmail) return res.status(202).json({ message: 'Nếu có thể đăng ký, mã xác minh đã được gửi.', expiresIn: 300, resendAfter: 60 })

    await issueEmailVerification(trimmedEmail, 'signup', {
      name: trimmedName,
      ...(normalizedUsername ? { username: normalizedUsername.username } : {}),
      passwordHash: await hashPassword(password),
      consent: { termsAt: new Date(), privacyAt: new Date(), version: 'v65' },
    })
    res.status(202).json({ message: 'Nếu có thể đăng ký, mã xác minh đã được gửi.', expiresIn: 300, resendAfter: 60 })
  }),
)

router.post(
  '/signup/verify',
  authEmailCodeLimiter,
  asyncHandler(async (req, res) => {
    const { email, code } = req.body ?? {}
    const trimmedEmail = normalizeEmail(email)
    if (!EMAIL_RE.test(trimmedEmail)) throw new HttpError(400, 'Email khong hop le.')

    const verification = await verifyEmailCode(trimmedEmail, 'signup', code)
    if (!verification.pendingName || !verification.pendingPasswordHash) {
      throw new HttpError(400, 'Yeu cau dang ky khong hop le. Vui long dang ky lai.')
    }
    if (await findUserByEmail(trimmedEmail)) {
      throw new HttpError(409, 'Email nay da duoc dang ky. Vui long dang nhap.')
    }

    if (verification.pendingUsername && await findUserByUsername(verification.pendingUsername)) {
      throw new HttpError(409, 'Tên đăng nhập đã được sử dụng. Vui lòng đăng ký lại.')
    }
    try {
      await createUser({
        name: verification.pendingName,
        email: trimmedEmail,
        ...(verification.pendingUsername ? { username: verification.pendingUsername } : {}),
        passwordHash: verification.pendingPasswordHash,
        provider: 'form',
        emailVerified: true,
        planId: DEFAULT_PLAN_ID,
        consent: verification.pendingConsent,
      })
    } catch (error) {
      // Unique MongoDB indexes arbitrate simultaneous registrations; translate
      // the losing insert into a safe conflict instead of leaking E11000.
      if (error?.code === 11000) {
        throw new HttpError(409, 'This account could not be activated. Sign in or choose another username and register again.')
      }
      throw error
    }
    // Activation and sign-in are separate steps: never establish a session
    // implicitly from an email-verification request.
    res.status(201).json({ message: 'Email verified and account activated. Please sign in.' })
  }),
)

router.post(
  '/password-reset/request',
  authEmailCodeLimiter,
  asyncHandler(async (req, res) => {
    const trimmedEmail = normalizeEmail(req.body?.email)
    if (!EMAIL_RE.test(trimmedEmail)) throw new HttpError(400, 'Email khong hop le.')

    await verifyCaptcha(req.body.captchaToken, 'password_reset')
    assertEmailServiceAvailable()
    await reserveEmailAttempt(trimmedEmail, 'password_reset')
    const user = await findUserByEmail(trimmedEmail)
    if (accountEnabled(user) && user.emailVerified === true) {
      await issueEmailVerification(trimmedEmail, 'password_reset', { userId: user.id, authVersion: user.authVersion ?? 0 })
    }
    res.status(202).json({ message: 'Nếu email phù hợp, mã đặt lại mật khẩu đã được gửi.', expiresIn: 300, resendAfter: 60 })
  }),
)

router.post(
  '/password-reset/confirm',
  authEmailCodeLimiter,
  asyncHandler(async (req, res) => {
    const { email, code, password } = req.body ?? {}
    const trimmedEmail = normalizeEmail(email)
    if (!EMAIL_RE.test(trimmedEmail)) throw new HttpError(400, 'Email khong hop le.')
    validateNewPassword(password)

    const user = await findUserByEmail(trimmedEmail)
    const challenge = await verifyEmailCode(trimmedEmail, 'password_reset', code)
    if (!accountEnabled(user) || user.emailVerified !== true || challenge.pendingUserId !== user.id || challenge.pendingAuthVersion !== (user.authVersion ?? 0)) throw new HttpError(400, 'Mã xác minh không hợp lệ, đã hết hạn hoặc đã được sử dụng.')
    const changed = await UserModel.updateOne({ id: user.id, email: trimmedEmail, emailVerified: true, $or: [{ authVersion: challenge.pendingAuthVersion }, ...(challenge.pendingAuthVersion === 0 ? [{ authVersion: { $exists: false } }] : [])] }, { $set: { passwordHash: await hashPassword(password) }, $inc: { authVersion: 1 } })
    if (!changed.matchedCount) throw new HttpError(400, 'Yêu cầu xác minh không còn hợp lệ.')
    // The old password may have been compromised — sign every device out.
    await revokeAllUserSessions(user.id)
    await MobileRefreshTokenModel.updateMany({ userId: user.id, revokedAt: null }, { $set: { revokedAt: new Date() } })
    await recordAccountEvent(user.id, 'password_changed')
    res.json({ message: 'Mat khau da duoc dat lai. Vui long dang nhap.' })
  }),
)

router.post(
  '/signin',
  authSigninLimiter,
  asyncHandler(async (req, res) => {
    const { password } = req.body ?? {}
    const identifier = req.body?.identifier ?? req.body?.username ?? req.body?.email
    if (typeof identifier !== 'string' || !identifier.trim() || identifier.length > 254 ||
        typeof password !== 'string' || !password || Buffer.byteLength(password, 'utf8') > 72) {
      throw new HttpError(400, 'Tên đăng nhập/email hoặc mật khẩu không hợp lệ.')
    }
    const key = identifier.trim().toLowerCase()
    if (key.includes('@')) normalizeEmail(key)
    else normalizeUsername(key)
    if (await loginCaptchaRequired(req.ip)) await verifyCaptcha(req.body.captchaToken, 'signin')
    const user = key.includes('@') ? await findUserByEmail(key) : await findUserByUsername(key)
    const passwordMatches = await verifyPassword(password, user?.passwordHash || await dummyHash)
    if (!user?.passwordHash || !passwordMatches || !passwordLoginAllowed(user, { allowUnverified: localDevelopmentSignupAllowed(req) })) {
      await recordLoginOutcome(req.ip, false)
      const error = new HttpError(401, 'Tên đăng nhập/email hoặc mật khẩu không chính xác.')
      if (await loginCaptchaRequired(req.ip)) error.publicCode = 'CAPTCHA_REQUIRED'
      throw error
    }
    await recordLoginOutcome(req.ip, true)

    await sendAuthenticated(res, req, user)
  }),
)

router.post('/signup/resend', authEmailCodeLimiter, asyncHandler(async (req, res) => {
  const email = normalizeEmail(req.body?.email)
  await verifyCaptcha(req.body?.captchaToken, 'signup_resend')
  assertEmailServiceAvailable()
  await reserveEmailAttempt(email, 'signup')
  const timing = await resendSignupVerification(email)
  res.status(202).json({ message: 'Nếu yêu cầu phù hợp, mã mới đã được gửi.', ...timing })
}))

router.post('/email-verification/request', authEmailCodeLimiter, asyncHandler(async (req, res) => {
  const email = normalizeEmail(req.body?.email)
  await verifyCaptcha(req.body?.captchaToken, 'email_verify')
  assertEmailServiceAvailable()
  await reserveEmailAttempt(email, 'email_verify')
  const user = await findUserByEmail(email)
  if (accountEnabled(user) && user.emailVerified !== true) await issueEmailVerification(email, 'email_verify', { userId: user.id, authVersion: user.authVersion ?? 0 })
  res.status(202).json({ message: 'Nếu yêu cầu phù hợp, mã xác minh đã được gửi.', expiresIn: 300, resendAfter: 60 })
}))
router.post('/email-verification/confirm', authEmailCodeLimiter, asyncHandler(async (req, res) => {
  const email = normalizeEmail(req.body?.email)
  const code = await verifyEmailCode(email, 'email_verify', req.body?.code)
  const result = await UserModel.updateOne({ id: code.pendingUserId, email, $or: [{ authVersion: code.pendingAuthVersion }, ...(code.pendingAuthVersion === 0 ? [{ authVersion: { $exists: false } }] : [])] }, { $set: { emailVerified: true } })
  if (!result.matchedCount) throw new HttpError(400, 'Yêu cầu xác minh không còn hợp lệ.')
  res.json({ message: 'Email đã được xác minh. Vui lòng đăng nhập.' })
}))

router.get('/oauth/challenge', authGeneralLimiter, attachUserIfPresent, asyncHandler(async (req, res) => {
  const { provider, purpose = 'signin' } = req.query
  if ((provider === 'google' && !env.googleClientId) || (provider === 'facebook' && !facebookConfigured())) {
    throw new HttpError(503, 'Đăng nhập mạng xã hội chưa được cấu hình.')
  }
  const nonce = await createOAuthChallenge(req, res, provider, purpose)
  res.json({ nonce })
}))

for (const provider of ['google', 'facebook']) {
  const configured = () => provider === 'google' ? Boolean(env.googleClientId) : facebookConfigured()
  const verify = (req, nonce) => provider === 'google'
    ? verifyGoogleCredential(req.body?.credential, nonce) : verifyFacebookCredential(req.body?.accessToken)
  router.post(`/reauth/${provider}`, requireAuth, authGoogleLimiter, asyncHandler(async (req, res) => {
    if (!configured()) throw new HttpError(503, 'Xác thực mạng xã hội chưa khả dụng.')
    const nonce = await consumeOAuthChallenge(req, res, provider, 'reauth')
    const identity = await verify(req, nonce), user = await findUserById(req.userId)
    if (user[provider === 'google' ? 'googleSub' : 'facebookId'] !== identity.subject) throw new HttpError(401, 'Phải xác thực bằng tài khoản đã liên kết hiện tại.')
    await AuthSessionModel.updateOne({ jti: req.sessionId, userId: req.userId, revokedAt: null }, { $set: { reauthenticatedAt: new Date() } })
    res.json({ reauthenticated: true, expiresIn: 300 })
  }))
  router.post(`/${provider}`, authGoogleLimiter, asyncHandler(async (req, res) => {
    if (!configured()) throw new HttpError(503, `Đăng nhập ${provider} hiện chưa được cấu hình.`)
    const nonce = await consumeOAuthChallenge(req, res, provider, 'signin')
    const identity = await verify(req, nonce)
    const user = await oauthAccount(provider, identity, { termsConsent: req.body?.termsConsent, privacyConsent: req.body?.privacyConsent, captchaToken: req.body?.captchaToken })
    await sendAuthenticated(res, req, user)
  }))
  router.post(`/identities/${provider}`, requireAuth, authGoogleLimiter, asyncHandler(async (req, res) => {
    if (!configured()) throw new HttpError(503, 'Liên kết mạng xã hội chưa khả dụng.')
    await requireRecentAuthentication(req)
    const nonce = await consumeOAuthChallenge(req, res, provider, 'link')
    const identity = await verify(req, nonce)
    const user = await oauthAccount(provider, identity, { userId: req.userId })
    res.json({ user: toPublicUser(user) })
  }))
  router.delete(`/identities/${provider}`, requireAuth, authGeneralLimiter, asyncHandler(async (req, res) => {
    await requireRecentAuthentication(req)
    const user = await unlinkOAuthAccount(req.userId, provider)
    res.json({ user: toPublicUser(user) })
  }))
}

router.get('/sessions', requireAuth, authGeneralLimiter, asyncHandler(async (req, res) => {
  const sessions = await AuthSessionModel.find({ userId: req.userId, revokedAt: null, expiresAt: { $gt: new Date() } }).sort({ createdAt: -1 }).lean()
  res.json({ sessions: sessions.map(session => ({ id: session.jti, createdAt: session.createdAt, expiresAt: session.expiresAt,
    authenticatedAt: session.authenticatedAt || session.createdAt,
    deviceLabel: session.deviceLabel || null, kind: session.kind || 'unknown', rememberMe: session.rememberMe === true, current: session.jti === req.sessionId })) })
}))
router.post('/reauth', requireAuth, authSigninLimiter, asyncHandler(async (req, res) => {
  if (await loginCaptchaRequired(req.ip)) await verifyCaptcha(req.body?.captchaToken, 'reauth')
  const user = await findUserById(req.userId)
  if (typeof req.body?.password !== 'string' || !user?.passwordHash || !await verifyPassword(req.body.password, user.passwordHash)) {
    await recordLoginOutcome(req.ip, false)
    const error = new HttpError(401, 'Không thể xác thực lại. Vui lòng kiểm tra thông tin đăng nhập.')
    if (await loginCaptchaRequired(req.ip)) error.publicCode = 'CAPTCHA_REQUIRED'
    throw error
  }
  await recordLoginOutcome(req.ip, true)
  await AuthSessionModel.updateOne({ jti: req.sessionId, userId: req.userId, revokedAt: null, expiresAt: { $gt: new Date() } }, { $set: { reauthenticatedAt: new Date() } })
  res.json({ reauthenticated: true, expiresIn: 300 })
}))
router.post('/session/refresh', requireAuth, authGeneralLimiter, asyncHandler(async (req, res) => {
  const session = await AuthSessionModel.findOneAndUpdate({ jti: req.sessionId, userId: req.userId, $or: [{ kind: 'web' }, { kind: { $exists: false } }], revokedAt: null,
    expiresAt: { $gt: new Date() } }, { $set: { revokedAt: new Date() } }, { new: true }).lean()
  if (!session) throw new HttpError(401, 'Phiên đăng nhập đã hết hiệu lực.')
  await revokeSession(req.sessionId)
  const user = await findUserById(req.userId)
  await issueWebSession(res, req, user, { rememberMe: session.rememberMe, expiresInSeconds: Math.min(session.rememberMe ? 30 * 86400 : 8 * 3600, Math.max(1, Math.floor((session.expiresAt - Date.now()) / 1000))), refreshed: true,
    authenticatedAt: session.authenticatedAt || session.createdAt, reauthenticatedAt: session.reauthenticatedAt })
  res.json({ user: toPublicUser(user) })
}))
router.delete('/sessions/:id', requireAuth, authGeneralLimiter, asyncHandler(async (req, res) => {
  const result = await AuthSessionModel.findOneAndUpdate({ jti: req.params.id, userId: req.userId }, { $set: { revokedAt: new Date() } }).lean()
  if (!result) throw new HttpError(404, 'Không tìm thấy phiên đăng nhập.')
  await revokeSession(req.params.id)
  await recordAccountEvent(req.userId, 'sessions_revoked')
  res.status(204).end()
}))
router.post('/sessions/revoke-all', requireAuth, authGeneralLimiter, asyncHandler(async (req, res) => {
  await UserModel.updateOne({ id: req.userId }, { $inc: { authVersion: 1 } })
  await revokeAllUserSessions(req.userId)
  await MobileRefreshTokenModel.updateMany({ userId: req.userId, revokedAt: null }, { $set: { revokedAt: new Date() } })
  await recordAccountEvent(req.userId, 'sessions_revoked')
  res.clearCookie(AUTH_COOKIE_NAME, { ...COOKIE_OPTIONS, maxAge: undefined })
  res.status(204).end()
}))
router.post('/signout', authGeneralLimiter, asyncHandler(async (req, res) => {
  // Revoke the current session if a token is present
  const token = extractToken(req)
  if (token) {
      const payload = verifySessionToken(token)
      if (payload?.jti) {
        await revokeSession(payload.jti)
        await recordAccountEvent(payload.userId, 'logout')
      }
  }
  res.clearCookie(AUTH_COOKIE_NAME, { ...COOKIE_OPTIONS, maxAge: undefined })
  res.status(204).end()
}))

router.post(
  '/mobile/refresh',
  authGeneralLimiter,
  asyncHandler(async (req, res) => {
    const { refreshToken } = req.body ?? {}
    if (typeof refreshToken !== 'string' || !refreshToken) {
      throw new HttpError(400, 'A refresh token is required.')
    }
    const tokens = await rotateMobileRefreshToken(refreshToken)
    if (!tokens) throw new HttpError(401, 'Invalid or expired refresh token.')
    res.json({ tokens })
  }),
)

router.post(
  '/mobile/signout',
  requireAuth,
  authGeneralLimiter,
  asyncHandler(async (req, res) => {
    const { refreshToken } = req.body ?? {}
    if (typeof refreshToken === 'string' && refreshToken) {
      await revokeMobileRefreshToken(req.userId, refreshToken)
    }
    res.status(204).end()
  }),
)

router.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    await syncUserProStatus(req.userId)
    const user = await findUserById(req.userId)
    if (!user) throw new HttpError(404, 'Không tìm thấy tài khoản.')
    res.json({ user: toPublicUser(user) })
  }),
)

export default router
