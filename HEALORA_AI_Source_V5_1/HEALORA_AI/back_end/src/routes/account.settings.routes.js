import { Router } from 'express'
import { asyncHandler } from '../utils/asyncHandler.js'
import { HttpError } from '../utils/httpError.js'
import { UserModel } from '../db/user.model.js'
import { findUserById, findUserByEmail, toPublicUser } from '../db/usersRepo.js'
import { normalizeUsername, normalizeEmail } from '../utils/accountValidation.js'
import { requireRecentAuthentication } from '../services/auth/oauthAccounts.js'
import { issueWebSession } from '../services/auth/webSession.js'
import { revokeAllUserSessions } from '../services/auth/authCache.js'
import { MobileRefreshTokenModel } from '../db/mobile_refresh_token.model.js'
import { AuthSessionModel } from '../db/auth_session.model.js'
import { recordAccountEvent } from '../services/auth/accountEvents.js'
import { AccountEventModel } from '../db/account_event.model.js'
import { verifyCaptcha, reserveEmailAttempt } from '../services/auth/captcha.js'
import { assertEmailServiceAvailable, issueEmailVerification, verifyEmailCode } from '../services/emailVerification.service.js'
import { ConversationModel } from '../db/conversation.model.js'
import { UserMemoryModel } from '../db/user_memory.model.js'
import { UserMemorySettingsModel } from '../db/user_memory_settings.model.js'
import { FeedbackModel } from '../db/feedback.model.js'
import { PaymentModel } from '../db/payment.model.js'
import { toPublicPayment } from '../utils/publicPayment.js'
import { decryptText } from '../utils/memoryCrypto.js'
import { MEDICAL_DISCLAIMERS } from '../utils/medicalSafety.js'
import { accountGeneralLimiter, accountPasswordLimiter } from '../middleware/rateLimiters.js'

const router = Router()
router.use(['/preferences', '/profile', '/email-change', '/security-events', '/notifications', '/data', '/support-access'], accountGeneralLimiter)
const enums = { theme: ['light', 'dark', 'system'], language: ['vi', 'en'], fontSize: ['standard', 'large'] }
const booleans = ['securityNotifications', 'feedbackNotifications', 'billingNotifications']
function keys(body, allowed) {
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some(key => !allowed.includes(key))) throw new HttpError(400, 'Dữ liệu cập nhật không hợp lệ.')
}
router.get('/preferences', asyncHandler(async (req, res) => res.json({ preferences: (await findUserById(req.userId))?.preferences || {} })))
router.patch('/preferences', asyncHandler(async (req, res) => {
  keys(req.body, [...Object.keys(enums), ...booleans])
  const patch = {}
  for (const [key, value] of Object.entries(req.body)) {
    if (enums[key] ? !enums[key].includes(value) : typeof value !== 'boolean') throw new HttpError(400, 'Tùy chọn không hợp lệ.')
    patch[`preferences.${key}`] = value
    if (key === 'theme') patch['preferences.themePreferenceSet'] = true
  }
  const user = await UserModel.findOneAndUpdate({ id: req.userId }, { $set: patch }, { new: true, runValidators: true }).lean()
  res.json({ user: toPublicUser(user) })
}))
router.patch('/profile', asyncHandler(async (req, res) => {
  keys(req.body, ['name', 'username', 'avatarStyle'])
  const user = await findUserById(req.userId), patch = {}
  if (req.body.name !== undefined) {
    if (typeof req.body.name !== 'string' || !req.body.name.trim() || req.body.name.trim().length > 100) throw new HttpError(400, 'Họ tên cần từ 1 đến 100 ký tự.')
    patch.name = req.body.name.trim()
  }
  if (req.body.avatarStyle !== undefined) {
    if (!['provider', 'blue', 'teal', 'navy'].includes(req.body.avatarStyle)) throw new HttpError(400, 'Ảnh đại diện không hợp lệ.')
    patch.avatarStyle = req.body.avatarStyle
  }
  if (req.body.username !== undefined) {
    const normalized = normalizeUsername(req.body.username)
    if (normalized.usernameKey !== user.usernameKey) {
      await requireRecentAuthentication(req)
      if (user.usernameChangedAt && Date.now() - new Date(user.usernameChangedAt).getTime() < 30 * 86400000) throw new HttpError(429, 'Chỉ được đổi username một lần trong 30 ngày.')
      Object.assign(patch, normalized, { usernameChangedAt: new Date() })
    }
  }
  const updated = await UserModel.findOneAndUpdate({ id: req.userId }, { $set: patch }, { new: true, runValidators: true }).lean()
  await recordAccountEvent(req.userId, 'profile_updated', { fields: Object.keys(patch).filter(key => !['usernameKey', 'usernameChangedAt'].includes(key)) })
  res.json({ user: toPublicUser(updated) })
}))
router.post('/email-change/request', accountPasswordLimiter, asyncHandler(async (req, res) => {
  await requireRecentAuthentication(req)
  const email = normalizeEmail(req.body?.email)
  await verifyCaptcha(req.body?.captchaToken, 'email_change')
  assertEmailServiceAvailable()
  await reserveEmailAttempt(email, 'email_change')
  const user = await findUserById(req.userId)
  if (!await findUserByEmail(email)) await issueEmailVerification(email, 'email_change', { userId: req.userId, authVersion: user.authVersion ?? 0 })
  res.status(202).json({ message: 'Nếu yêu cầu phù hợp, mã xác minh đã được gửi đến email mới.', expiresIn: 300, resendAfter: 60 })
}))
router.post('/email-change/confirm', accountPasswordLimiter, asyncHandler(async (req, res) => {
  await requireRecentAuthentication(req)
  const email = normalizeEmail(req.body?.email)
  const challenge = await verifyEmailCode(email, 'email_change', req.body?.code)
  if (challenge.pendingUserId !== req.userId) throw new HttpError(400, 'Mã xác minh không hợp lệ.')
  const session = await AuthSessionModel.findOne({ jti: req.sessionId, userId: req.userId }).lean()
  const user = await UserModel.findOneAndUpdate({ id: req.userId, $or: [{ authVersion: challenge.pendingAuthVersion }, ...(challenge.pendingAuthVersion === 0 ? [{ authVersion: { $exists: false } }] : [])] },
    { $set: { email, emailVerified: true }, $inc: { authVersion: 1 } }, { new: true, runValidators: true }).lean()
  if (!user) throw new HttpError(409, 'Thông tin xác thực đã thay đổi. Vui lòng thử lại.')
  await revokeAllUserSessions(req.userId)
  await MobileRefreshTokenModel.updateMany({ userId: req.userId, revokedAt: null }, { $set: { revokedAt: new Date() } })
  await issueWebSession(res, req, user, { rememberMe: session?.rememberMe === true })
  await recordAccountEvent(req.userId, 'email_changed')
  res.json({ user: toPublicUser(user) })
}))
router.get('/security-events', asyncHandler(async (req, res) => {
  const events = await AccountEventModel.find({ userId: req.userId }).sort({ createdAt: -1 }).limit(100).lean()
  res.json({ events: events.map(event => ({ id: event.id, action: event.action, createdAt: event.createdAt, self: event.actorId === req.userId })) })
}))
router.get('/support-access', asyncHandler(async (req, res) => {
  const list = await ConversationModel.find({ userId: req.userId }).select('id title createdAt adminReviewConsent').sort({ createdAt: -1 }).limit(100).lean()
  res.json({ conversations: list.map(item => ({ id: item.id, title: item.title, createdAt: item.createdAt, expiresAt: item.adminReviewConsent?.expiresAt || null })) })
}))
router.patch('/support-access/:id', asyncHandler(async (req, res) => {
  await requireRecentAuthentication(req)
  if (typeof req.body?.grant !== 'boolean') throw new HttpError(400, 'Explicit support access choice is required.')
  const consent = req.body.grant ? { grantedAt: new Date(), expiresAt: new Date(Date.now() + 24 * 3600000) } : {}
  const updated = await ConversationModel.findOneAndUpdate({ id: req.params.id, userId: req.userId }, { $set: { adminReviewConsent: consent } }, { new: true }).select('id adminReviewConsent').lean()
  if (!updated) throw new HttpError(404, 'Conversation not found.')
  res.json({ id: updated.id, expiresAt: updated.adminReviewConsent?.expiresAt || null })
}))
router.get('/notifications', asyncHandler(async (req, res) => {
  const user = await findUserById(req.userId), prefs = user.preferences || {}
  const [events, replies, payments] = await Promise.all([
    prefs.securityNotifications === false ? [] : AccountEventModel.find({ userId: req.userId, action: { $in: ['login', 'password_changed', 'email_changed', 'account_status_changed', 'role_changed', 'admin_conversation_view'] } }).sort({ createdAt: -1 }).limit(30).lean(),
    prefs.feedbackNotifications === false ? [] : FeedbackModel.find({ userId: req.userId, adminReply: { $type: 'string', $ne: '' } }).sort({ repliedAt: -1 }).limit(30).lean(),
    prefs.billingNotifications === false ? [] : PaymentModel.find({ userId: req.userId, status: { $in: ['success', 'failed'] } }).sort({ completedAt: -1 }).limit(30).lean(),
  ])
  const notifications = [...events.map(event => ({ id: event.id, type: 'security', action: event.action, at: event.createdAt })),
    ...replies.map(reply => ({ id: reply.id, type: 'feedback', action: 'feedback_replied', at: reply.repliedAt || reply.updatedAt })),
    ...payments.map(payment => ({ id: payment.id, type: 'billing', action: `payment_${payment.status}`, at: payment.completedAt || payment.createdAt }))]
  notifications.sort((a, b) => new Date(b.at) - new Date(a.at))
  res.json({ notifications: notifications.slice(0, 60), delivery: 'in_app_only' })
}))
router.get('/data/export', asyncHandler(async (req, res) => {
  await requireRecentAuthentication(req)
  const limit = 5000
  const [user, conversations, memories, settings, feedback, payments] = await Promise.all([
    findUserById(req.userId), ConversationModel.find({ userId: req.userId }).limit(limit + 1).lean(),
    UserMemoryModel.find({ userId: req.userId, status: { $ne: 'deleted' } }).limit(limit + 1).lean(),
    UserMemorySettingsModel.findOne({ userId: req.userId }).lean(),
    FeedbackModel.find({ userId: req.userId }).limit(limit + 1).lean(), PaymentModel.find({ userId: req.userId }).limit(limit + 1).lean(),
  ])
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Content-Disposition', 'attachment; filename="HEALORA_AI_Personal_Data.json"')
  res.setHeader('Cache-Control', 'no-store')
  res.json({ exportedAt: new Date(), sensitiveData: true, medicalDisclaimer: MEDICAL_DISCLAIMERS.vi,
    truncated: [conversations, memories, feedback, payments].some(list => list.length > limit), maxRecordsPerSection: limit,
    user: toPublicUser(user),
    conversations: conversations.slice(0, limit).map(c => ({ id: c.id, title: c.title, createdAt: c.createdAt, messages: c.messages.map(m => ({ id: m.id, role: m.role, content: m.content, createdAt: m.createdAt, ...(m.role === 'assistant' ? { medicalDisclaimer: MEDICAL_DISCLAIMERS[c.lang === 'en' ? 'en' : 'vi'] } : {}) })), medicalDisclaimer: MEDICAL_DISCLAIMERS[c.lang === 'en' ? 'en' : 'vi'] })),
    memories: memories.slice(0, limit).map(m => ({ id: m.id, category: m.category, content: decryptText(m.content), source: m.source, confirmationStatus: m.confirmationStatus, isLocked: m.isLocked, createdAt: m.createdAt, updatedAt: m.updatedAt })).filter(m => m.content !== null),
    memorySettings: settings ? Object.fromEntries(['memoryEnabled', 'autoExtractionEnabled', 'consentVersion', 'consentedAt', 'autoRememberAllergies', 'autoRememberChronic', 'autoRememberMedications', 'autoRememberEpisodes', 'autoRememberFoodAllergies', 'autoRememberHistory', 'autoRememberOther'].map(key => [key, settings[key]])) : null,
    feedback: feedback.slice(0, limit).map(f => ({ id: f.id, content: f.content, status: f.status, category: f.category, createdAt: f.createdAt, adminReply: f.adminReply, repliedAt: f.repliedAt })),
    payments: payments.slice(0, limit).map(toPublicPayment),
  })
}))
router.delete('/data/history', accountPasswordLimiter, asyncHandler(async (req, res) => {
  await requireRecentAuthentication(req)
  if (req.body?.confirmation !== 'DELETE_HISTORY') throw new HttpError(400, 'Cần xác nhận DELETE_HISTORY để xóa lịch sử.')
  await ConversationModel.deleteMany({ userId: req.userId })
  res.json({ success: true })
}))
export default router
