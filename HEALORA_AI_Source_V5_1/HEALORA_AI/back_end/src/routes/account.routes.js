import { Router } from 'express'
import { asyncHandler } from '../utils/asyncHandler.js'
import { HttpError } from '../utils/httpError.js'
import { requireAuth } from '../middleware/auth.js'
import {
  accountPasswordLimiter,
  accountGeneralLimiter,
} from '../middleware/rateLimiters.js'
import { getPlan, isValidPlanId, PLANS } from '../config/plans.js'
import { findUserById, updateUser, toPublicUser } from '../db/usersRepo.js'
import { UserModel } from '../db/user.model.js'
import { ConversationModel } from '../db/conversation.model.js'
import { SubscriptionModel } from '../db/subscription.model.js'
import { FeedbackModel } from '../db/feedback.model.js'
import { UserMemoryModel } from '../db/user_memory.model.js'
import { UserMemorySettingsModel } from '../db/user_memory_settings.model.js'
import { MemoryAuditModel } from '../db/memory_audit.model.js'
import { MobileRefreshTokenModel } from '../db/mobile_refresh_token.model.js'
import { PaymentModel } from '../db/payment.model.js'
import { AUTH_COOKIE_NAME } from '../utils/jwt.js'
import { hashPassword, verifyPassword, validateNewPassword } from '../utils/passwordHash.js'
import { revokeAllUserSessions } from '../services/auth/authCache.js'
import { issueWebSession } from '../services/auth/webSession.js'
import { issueMobileTokens } from '../services/mobileToken.service.js'
import settingsRouter from './account.settings.routes.js'
import { requireRecentAuthentication } from '../services/auth/oauthAccounts.js'
import { AuthSessionModel } from '../db/auth_session.model.js'
import { AuthChallengeModel } from '../db/auth_challenge.model.js'
import { EmailVerificationModel } from '../db/email_verification.model.js'
import { AccountEventModel } from '../db/account_event.model.js'
import { recordAccountEvent } from '../services/auth/accountEvents.js'
import { getUsageBucket, usagePeriod } from '../services/usage.js'
import { SystemLogModel } from '../db/systemLog.model.js'
import { UsageBucketModel } from '../db/usage_bucket.model.js'

const router = Router()

// Public endpoint so clients can fetch dynamic plan definitions and token limits
router.get('/plans', (req, res) => {
  res.json({ plans: PLANS })
})

router.use(requireAuth)
router.use(settingsRouter)

router.delete(
  '/delete',
  accountPasswordLimiter,
  asyncHandler(async (req, res) => {
    const confirmation = req.body?.confirmation
    if (confirmation !== 'DELETE') {
      throw new HttpError(400, 'Vui lòng nhập chính xác DELETE để xác nhận xóa tài khoản.')
    }
    await requireRecentAuthentication(req)

    const user = await findUserById(req.userId)
    if (!user) throw new HttpError(404, 'Không tìm thấy tài khoản.')

    // Invalidate every active session (web + mobile refresh tokens are removed
    // below) before the account itself disappears.
    await UserModel.updateOne({ id: req.userId }, { $set: { status: 'deleted' }, $inc: { authVersion: 1 } })
    await revokeAllUserSessions(req.userId)

    // Remove user-owned personal data. Payment records remain for financial
    // reconciliation, but their direct user reference is anonymized.
    await Promise.all([
      ConversationModel.deleteMany({ userId: req.userId }),
      FeedbackModel.deleteMany({ userId: req.userId }),
      UserMemoryModel.deleteMany({ userId: req.userId }),
      UserMemorySettingsModel.deleteOne({ userId: req.userId }),
      MemoryAuditModel.deleteMany({ userId: req.userId }),
      SubscriptionModel.deleteMany({ userId: req.userId }),
      UsageBucketModel.deleteMany({ userId: req.userId }),
      SystemLogModel.updateMany({ 'meta.userId': req.userId }, { $set: { 'meta.userId': 'deleted' } }),
      MobileRefreshTokenModel.deleteMany({ userId: req.userId }),
      AuthSessionModel.deleteMany({ userId: req.userId }),
      AuthChallengeModel.deleteMany({ userId: req.userId }),
      EmailVerificationModel.deleteMany({ $or: [{ pendingUserId: req.userId }, ...(user.email ? [{ email: user.email }] : [])] }),
      AccountEventModel.updateMany({ userId: req.userId }, { $set: { userId: 'deleted', actorId: 'deleted' }, $unset: { meta: 1 } }),
      AccountEventModel.updateMany({ actorId: req.userId }, { $set: { actorId: 'deleted' } }),
      PaymentModel.updateMany({ userId: req.userId }, { $set: { userId: 'deleted' } }),
    ])
    // Delete identity last. A partial database failure leaves access disabled
    // rather than reactivating an account whose deletion is incomplete.
    await UserModel.deleteOne({ id: req.userId })

    res.clearCookie(AUTH_COOKIE_NAME)
    res.json({ success: true, message: 'Tài khoản và dữ liệu cá nhân đã được xóa.' })
  }),
)

router.patch(
  '/name',
  accountGeneralLimiter,
  asyncHandler(async (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : ''
    if (!name || name.length > 100) throw new HttpError(400, 'Tên hiển thị cần từ 1 đến 100 ký tự.')
    const user = await updateUser(req.userId, { name })
    res.json({ user: toPublicUser(user) })
  }),
)

router.patch(
  '/plan',
  accountGeneralLimiter,
  asyncHandler(async (req, res) => {
    const { planId } = req.body ?? {}
    if (!isValidPlanId(planId)) throw new HttpError(400, 'Gói thuê bao không hợp lệ.')

    const user = await findUserById(req.userId)
    if (!user) throw new HttpError(404, 'Không tìm thấy tài khoản.')

    // Only planId=free is allowed here. Pro upgrades MUST go through the
    // PayPal capture flow (POST /api/payments/paypal/capture-order).
    if (planId === 'pro') {
      throw new HttpError(403, 'Vui lòng sử dụng thanh toán PayPal để nâng cấp gói Pro.')
    }

    const patch = { planId: 'free' }
    patch.subscriptionStatus = 'none'
    patch.subscriptionExpiresAt = null
    patch.autoRenew = false

    await SubscriptionModel.updateMany({ userId: req.userId, status: 'active' }, { $set: { status: 'canceled', autoRenew: false, canceledAt: new Date() } })
    const updatedUser = await updateUser(req.userId, patch)
    res.json({ user: toPublicUser(updatedUser), message: 'Đã chuyển về gói Miễn phí.' })
  }),
)

router.patch(
  '/autorenew',
  accountGeneralLimiter,
  asyncHandler(async (req, res) => {
    const { autoRenew } = req.body ?? {}
    if (typeof autoRenew !== 'boolean') throw new HttpError(400, 'Tùy chọn gia hạn không hợp lệ.')
    const user = await updateUser(req.userId, { autoRenew: !!autoRenew })
    res.json({ user: toPublicUser(user) })
  }),
)

router.get(
  '/usage',
  asyncHandler(async (req, res) => {
    const user = await findUserById(req.userId)
    if (!user) throw new HttpError(404, 'Không tìm thấy tài khoản.')
    const plan = getPlan(user.planId)
    const bucket = await getUsageBucket(req.userId), { start, resetsAt } = usagePeriod()
    const [counts, days] = await Promise.all([
      ConversationModel.aggregate([{ $match: { userId: req.userId } }, { $group: { _id: null, conversations: { $sum: 1 }, questions: { $sum: { $size: { $filter: { input: '$messages', as: 'message', cond: { $eq: ['$$message.role', 'user'] } } } } }, responses: { $sum: { $size: { $filter: { input: '$messages', as: 'message', cond: { $eq: ['$$message.role', 'assistant'] } } } } } } }]),
      SystemLogModel.aggregate([{ $match: { type: 'perf', 'meta.userId': req.userId, createdAt: { $gte: start, $lt: resetsAt } } }, { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, requests: { $sum: 1 }, inputTokens: { $sum: '$meta.inputTokens' }, outputTokens: { $sum: '$meta.outputTokens' }, totalTokens: { $sum: '$meta.totalTokens' } } }, { $sort: { _id: 1 } }]),
    ])
    const totals = days.reduce((acc, day) => ({ inputTokens: acc.inputTokens + day.inputTokens, outputTokens: acc.outputTokens + day.outputTokens }), { inputTokens: 0, outputTokens: 0 })
    res.json({ planId: plan.id, tokenLimit: plan.tokenLimit, tokensUsed: bucket.used, reservedTokens: bucket.reservations.filter(item => new Date(item.expiresAt) > new Date()).reduce((sum, item) => sum + item.tokens, 0),
      period: bucket.period, resetsAt: bucket.resetsAt, measurement: 'estimated_chars_plus_context_allowance', lifetimeTokensRecorded: user.tokensUsed ?? 0,
      counts: counts[0] ? { conversations: counts[0].conversations, questions: counts[0].questions, responses: counts[0].responses } : { conversations: 0, questions: 0, responses: 0 }, ...totals, days })
  }),
)

router.patch(
  '/password',
  accountPasswordLimiter,
  asyncHandler(async (req, res) => {
    const { oldPassword, newPassword } = req.body ?? {}
    validateNewPassword(newPassword)
    if (typeof newPassword !== 'string' || newPassword.trim().length < 6 || Buffer.byteLength(newPassword, 'utf8') > 72 ||
        (oldPassword !== undefined && typeof oldPassword !== 'string')) {
      throw new HttpError(400, 'Mật khẩu mới phải có ít nhất 6 ký tự.')
    }

    const user = await findUserById(req.userId)
    if (!user) throw new HttpError(404, 'Không tìm thấy tài khoản.')
    if (!user.passwordHash) {
      throw new HttpError(400, 'Dùng quy trình Quên mật khẩu với email đã xác minh để thiết lập mật khẩu.')
    }

    if (user.passwordHash) {
      const isMatch = await verifyPassword(oldPassword || '', user.passwordHash)
      if (!isMatch) throw new HttpError(400, 'Mật khẩu cũ không chính xác.')
    }

    const updatedCredentials = await UserModel.findOneAndUpdate({ id: req.userId, passwordHash: user.passwordHash },
      { $set: { passwordHash: await hashPassword(newPassword) }, $inc: { authVersion: 1 } }, { new: true }).lean()
    if (!updatedCredentials) throw new HttpError(409, 'Thông tin xác thực đã thay đổi. Vui lòng đăng nhập lại.')

    // Kick every other device out of the account. The current request then
    // receives a brand-new session so this device stays signed in.
    const currentSession = await AuthSessionModel.findOne({ userId: req.userId, jti: req.sessionId }).lean()
    await revokeAllUserSessions(req.userId)
    await MobileRefreshTokenModel.updateMany({ userId: req.userId, revokedAt: null }, { $set: { revokedAt: new Date() } })
    await recordAccountEvent(req.userId, 'password_changed')
    if (req.body?.client === 'mobile') {
      const tokens = await issueMobileTokens(req.userId, updatedCredentials.authVersion)
      return res.json({ success: true, message: 'Đổi mật khẩu thành công.', tokens })
    }
    await issueWebSession(res, req, updatedCredentials, { rememberMe: currentSession?.rememberMe === true })
    res.json({ success: true, message: 'Đổi mật khẩu thành công.' })
  }),
)

export default router
