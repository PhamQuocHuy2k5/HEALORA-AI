import { randomBytes, createHash } from 'node:crypto'
import { AuthChallengeModel } from '../../db/auth_challenge.model.js'
import { AuthSessionModel } from '../../db/auth_session.model.js'
import { UserModel } from '../../db/user.model.js'
import { createUser, findUserByEmail } from '../../db/usersRepo.js'
import { DEFAULT_PLAN_ID } from '../../config/plans.js'
import { env } from '../../config/env.js'
import { HttpError } from '../../utils/httpError.js'
import { verifyCaptcha } from './captcha.js'

const fieldFor = provider => provider === 'google' ? 'googleSub' : 'facebookId'
const cookieFor = provider => `healora_oauth_${provider}`
const digest = nonce => createHash('sha256').update(nonce).digest('hex')

export async function requireRecentAuthentication(req) {
  const session = req.sessionId ? await AuthSessionModel.findOne({ jti: req.sessionId, userId: req.userId, revokedAt: null,
    expiresAt: { $gt: new Date() }, $or: [{ reauthenticatedAt: { $gte: new Date(Date.now() - 300000) } }, { authenticatedAt: { $gte: new Date(Date.now() - 300000) } }, { authenticatedAt: { $exists: false }, createdAt: { $gte: new Date(Date.now() - 300000) } }] }).lean() : null
  if (!session) {
    const error = new HttpError(403, 'Vui lòng xác thực lại trước khi thực hiện thao tác nhạy cảm.')
    error.publicCode = 'REAUTH_REQUIRED'; throw error
  }
}
export async function createOAuthChallenge(req, res, provider, purpose) {
  if (!['google', 'facebook'].includes(provider) || !['signin', 'link', 'reauth'].includes(purpose)) throw new HttpError(400, 'Invalid OAuth request.')
  if (purpose === 'link') {
    if (!req.userId) throw new HttpError(401, 'Vui lòng đăng nhập.')
    await requireRecentAuthentication(req)
  }
  if (purpose === 'reauth' && !req.userId) throw new HttpError(401, 'Vui lòng đăng nhập.')
  const nonce = randomBytes(32).toString('base64url')
  await AuthChallengeModel.create({ digest: digest(nonce), kind: 'oauth', provider, purpose,
    ...(['link', 'reauth'].includes(purpose) ? { userId: req.userId } : {}), expiresAt: new Date(Date.now() + 300000) })
  res.cookie(cookieFor(provider), nonce, { httpOnly: true, sameSite: 'strict', secure: env.cookieSecure, maxAge: 300000, path: '/api/auth' })
  return nonce
}
export async function consumeOAuthChallenge(req, res, provider, purpose) {
  const nonce = req.body?.nonce
  if (typeof nonce !== 'string' || nonce.length > 100 || nonce !== req.cookies?.[cookieFor(provider)]) throw new HttpError(401, 'Phiên xác thực không hợp lệ. Vui lòng thử lại.')
  const challenge = await AuthChallengeModel.findOneAndDelete({ digest: digest(nonce), kind: 'oauth', provider, purpose,
    ...(['link', 'reauth'].includes(purpose) ? { userId: req.userId } : {}), expiresAt: { $gt: new Date() } }).lean()
  res.clearCookie(cookieFor(provider), { path: '/api/auth', secure: env.cookieSecure, httpOnly: true, sameSite: 'strict' })
  if (!challenge) throw new HttpError(401, 'Phiên xác thực đã hết hạn hoặc đã được sử dụng.')
  return nonce
}
export async function oauthAccount(provider, identity, { userId, termsConsent, privacyConsent, captchaToken } = {}) {
  const field = fieldFor(provider)
  if (!identity?.subject) throw new HttpError(401, 'Invalid OAuth identity.')
  if (userId) {
    const user = await UserModel.findOneAndUpdate({ id: userId, $or: [{ [field]: { $exists: false } }, { [field]: identity.subject }] },
      { $set: { [field]: identity.subject } }, { new: true, runValidators: true }).lean()
    if (!user) throw new HttpError(409, 'Tài khoản đã có liên kết khác với nhà cung cấp này.')
    return user
  }
  const existing = await UserModel.findOne({ [field]: identity.subject }).lean()
  if (existing) return existing
  if (identity.email && await findUserByEmail(identity.email)) {
    const error = new HttpError(409, 'Hãy đăng nhập bằng phương thức hiện có rồi liên kết tài khoản trong phần Cài đặt.')
    error.publicCode = 'OAUTH_LINK_REQUIRED'; throw error
  }
  if (termsConsent !== true || privacyConsent !== true) throw new HttpError(400, 'Vui lòng chọn Đăng ký và đồng ý điều khoản cùng chính sách quyền riêng tư trước khi tạo tài khoản bằng mạng xã hội.')
  await verifyCaptcha(captchaToken, 'signup')
  return createUser({ name: identity.name, email: identity.email, emailVerified: identity.emailVerified,
    provider, [field]: identity.subject, passwordHash: null, planId: DEFAULT_PLAN_ID, picture: identity.picture,
    consent: { termsAt: new Date(), privacyAt: new Date(), version: 'v65' } })
}
export async function unlinkOAuthAccount(userId, provider) {
  if (!['google', 'facebook'].includes(provider)) throw new HttpError(400, 'Invalid provider.')
  const field = fieldFor(provider)
  const other = fieldFor(provider === 'google' ? 'facebook' : 'google')
  const result = await UserModel.findOneAndUpdate({ id: userId, [field]: { $type: 'string' },
    $or: [{ passwordHash: { $type: 'string', $ne: '' } }, { [other]: { $type: 'string' } }],
  }, { $unset: { [field]: 1 } }, { new: true }).lean()
  if (!result) throw new HttpError(409, 'Không thể hủy phương thức đăng nhập cuối cùng hoặc liên kết không tồn tại.')
  return result
}
