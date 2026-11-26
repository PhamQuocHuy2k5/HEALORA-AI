import { Router } from 'express'
import { requireAuth, requireAdmin } from '../middleware/auth.js'
import { adminLimiter } from '../middleware/rateLimiters.js'
import { asyncHandler } from '../utils/asyncHandler.js'
import { HttpError } from '../utils/httpError.js'
import { UserModel } from '../db/user.model.js'
import { PaymentModel } from '../db/payment.model.js'
import { ConversationModel } from '../db/conversation.model.js'
import { SystemLogModel } from '../db/systemLog.model.js'
import { FeedbackModel } from '../db/feedback.model.js'
import { toPublicUser } from '../db/usersRepo.js'
import { toPublicPayment } from '../utils/publicPayment.js'
import { knowledgeCatalog, observedEvaluation } from '../services/rag/governance.js'
import { requireRecentAuthentication } from '../services/auth/oauthAccounts.js'
import { recordAccountEvent } from '../services/auth/accountEvents.js'
import { revokeAllUserSessions } from '../services/auth/authCache.js'
import { MobileRefreshTokenModel } from '../db/mobile_refresh_token.model.js'
import { SubscriptionModel } from '../db/subscription.model.js'
import { syncUserProStatus } from '../services/subscription.service.js'

const router = Router()
// Operational metadata only. Health text and owner identifiers are excluded.
const conversationSummary = item => ({ id: item.id, title: 'Private conversation', createdAt: item.createdAt,
  urgency: item.urgency, lang: item.lang, isGuest: item.isGuest, flagged: item.flagged,
  reviewAllowed: Boolean(item.adminReviewConsent?.expiresAt && new Date(item.adminReviewConsent.expiresAt) > new Date()),
  messageCount: item.messageCount ?? item.messages?.length ?? 0 })

// Escape user-supplied search text before embedding it in $regex filters so
// special characters cannot break the query or trigger ReDoS patterns.
function escapeRegex(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
const caseInsensitive = (text) => ({ $regex: escapeRegex(text), $options: 'i' })

// Bắt buộc quyền Admin & áp dụng Admin Rate Limiter
router.use(requireAuth, requireAdmin, adminLimiter)

router.get('/knowledge-base', asyncHandler(async (_req, res) => {
  try { res.json({ catalog: knowledgeCatalog() }) }
  catch { throw new HttpError(503, 'Danh mục tài liệu chưa khả dụng hoặc cần rà soát lại.') }
}))

router.get('/ai-evaluation', asyncHandler(async (_req, res) => {
  res.json({ evaluation: await observedEvaluation() })
}))

// ─── 1. TỔNG QUAN (DASHBOARD OVERVIEW) ──────────────────────────────────────
router.get(
  '/stats/overview',
  asyncHandler(async (req, res) => {
    const now = new Date()
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    const startOfWeek = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
    const startOfMonth = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)

    const logToday = await SystemLogModel.countDocuments({ type: 'perf', createdAt: { $gte: startOfToday } })
    const logWeek = await SystemLogModel.countDocuments({ type: 'perf', createdAt: { $gte: startOfWeek } })
    const logMonth = await SystemLogModel.countDocuments({ type: 'perf', createdAt: { $gte: startOfMonth } })

    const convToday = await ConversationModel.countDocuments({ createdAt: { $gte: startOfToday } })
    const convWeek = await ConversationModel.countDocuments({ createdAt: { $gte: startOfWeek } })
    const convMonth = await ConversationModel.countDocuments({ createdAt: { $gte: startOfMonth } })

    const chatToday = convToday
    const chatWeek = convWeek
    const chatMonth = convMonth

    const activeUsersList = await ConversationModel.distinct('userId', { createdAt: { $gte: startOfMonth } })
    const activeUsers = activeUsersList.length

    const avgResponseTimeAggregate = await SystemLogModel.aggregate([
      { $match: { type: 'perf', createdAt: { $gte: startOfMonth } } },
      { $group: { _id: null, avgTime: { $avg: '$meta.durationMs' } } }
    ])
    let avgResponseTimeMs = Math.round(avgResponseTimeAggregate[0]?.avgTime || 0)
    if (avgResponseTimeAggregate[0]?.avgTime == null) {
      const convAvg = await ConversationModel.aggregate([
        { $match: { responseTimeMs: { $gt: 0 }, createdAt: { $gte: startOfMonth } } },
        { $group: { _id: null, avgTime: { $avg: '$responseTimeMs' } } }
      ])
      avgResponseTimeMs = Math.round(convAvg[0]?.avgTime || 0)
    }

    const emergencyChats = await ConversationModel.countDocuments({ urgency: 'emergency', createdAt: { $gte: startOfMonth } })
    const warningChats = await ConversationModel.countDocuments({ urgency: 'warning', createdAt: { $gte: startOfMonth } })
    const normalChats = await ConversationModel.countDocuments({ urgency: 'normal', createdAt: { $gte: startOfMonth } })
    
    const totalRecordedUrgency = emergencyChats + warningChats + normalChats
    const realNormal = normalChats
    const totalChats = totalRecordedUrgency
    const emergencyRate = totalChats ? Math.round((emergencyChats / totalChats) * 100) : 0

    const topSymptoms = await ConversationModel.aggregate([
      { $match: { createdAt: { $gte: startOfMonth } } },
      { $unwind: '$symptomsMatched' },
      { $group: { _id: '$symptomsMatched', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 6 }
    ])

    // Count only explicitly stored symptom tags, never assistant-authored prose.

    const revenueStats = await PaymentModel.aggregate([
      { $match: { status: 'success' } },
      { $group: { _id: { $ifNull: ['$currency', 'UNKNOWN'] }, total: { $sum: '$amount' }, count: { $sum: 1 } } },
      { $sort: { _id: 1 } }
    ])
    const proUsersCount = await UserModel.countDocuments({ planId: 'pro' })
    // Report only actually recorded payment amounts. Never fabricate revenue
    // by multiplying user counts with an assumed price.
    const revenueByCurrency = revenueStats.map(item => ({ currency: item._id, amount: item.total, count: item.count }))

    res.json({
      overview: {
        chatCounts: { today: chatToday, week: chatWeek, month: chatMonth },
        requestCounts: { today: logToday, week: logWeek, month: logMonth },
        reportingWindowDays: 30,
        activeUsers,
        avgResponseTimeMs,
        emergencyRate,
        urgencyDistribution: {
          emergency: emergencyChats,
          warning: warningChats,
          normal: realNormal
        },
        topSymptoms,
        revenueByCurrency,
        proUsersCount
      }
    })
  })
)

// ─── 2. DANH SÁCH TOÀN BỘ PHIÊN HỘI THOẠI (CÓ BỘ LỌC + PHÂN TRANG) ────────────
router.get(
  '/conversations',
  asyncHandler(async (req, res) => {
    const page = Math.max(1, Number(req.query.page) || 1)
    const limit = Math.min(100, Math.max(1, Math.floor(Number(req.query.limit) || 10)))
    const search = (typeof req.query.search === 'string' ? req.query.search : '').trim().slice(0, 200)
    const urgency = req.query.urgency
    const lang = req.query.lang
    const isGuest = req.query.isGuest

    const filter = {}

    if (search) {
      filter.id = caseInsensitive(search)
    }
    if (urgency) {
      filter.urgency = urgency
    }
    if (lang) {
      filter.lang = lang
    }
    if (isGuest !== undefined && isGuest !== '') {
      filter.isGuest = isGuest === 'true'
    }

    const skip = (page - 1) * limit
    const total = await ConversationModel.countDocuments(filter)
    const list = await ConversationModel.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean()

    res.json({
      conversations: list.map(conversationSummary),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit)
      }
    })
  })
)

// ─── 3. CHI TIẾT PHIÊN CHAT ──────────────────────────────────────────────────
router.get(
  '/conversations/:id',
  asyncHandler(async (req, res) => {
    const { id } = req.params
    const conversation = await ConversationModel.findOne({ id }).lean()
    if (!conversation) throw new HttpError(404, 'Không tìm thấy cuộc hội thoại.')
    if (!(conversation.adminReviewConsent?.expiresAt && new Date(conversation.adminReviewConsent.expiresAt) > new Date())) throw new HttpError(403, 'The owner has not granted time-limited support access to this conversation.')
    await requireRecentAuthentication(req)
    await recordAccountEvent(conversation.userId, 'admin_conversation_view', { actorId: req.userId })
    res.json({ conversation })
  })
)

// ─── 4. GẮN CỜ REVIEW HỘI THOẠI ──────────────────────────────────────────────
router.patch(
  '/conversations/:id/flag',
  asyncHandler(async (req, res) => {
    const { id } = req.params
    const { flagged, flaggedReason } = req.body ?? {}

    const conversation = await ConversationModel.findOneAndUpdate(
      { id },
      { 
        $set: { 
          flagged: !!flagged,
          flaggedReason: flagged ? (flaggedReason || 'Cần kiểm tra y khoa') : null
        } 
      },
      { new: true }
    ).lean()

    if (!conversation) throw new HttpError(404, 'Không tìm thấy cuộc hội thoại.')
    res.json({ success: true, conversation: conversationSummary(conversation) })
  })
)

// ─── 5. GIÁM SÁT AN TOÀN Y TẾ & VẬN HÀNH (OPS LOGS) ──────────────────────────
router.get(
  '/ops/logs',
  asyncHandler(async (req, res) => {
    const errors = await SystemLogModel.find({ type: 'error' })
      .sort({ createdAt: -1 })
      .limit(30)
      .lean()

    // Latest 15 days first, then restore ascending day order for the chart.
    const rawCostStats = await SystemLogModel.aggregate([
      { $match: { type: 'perf' } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
          totalCost: { $sum: '$meta.costUsd' },
          totalTokens: { $sum: '$meta.totalTokens' }
        }
      },
      { $sort: { _id: -1 } },
      { $limit: 15 }
    ])
    const costStats = [...rawCostStats].reverse()

    const uptimeSec = process.uptime()
    const days = Math.floor(uptimeSec / 86400)
    const hours = Math.floor((uptimeSec % 86400) / 3600)
    const minutes = Math.floor((uptimeSec % 3600) / 60)
    
    let uptimeTimeTag = `${minutes}m`
    if (days > 0) uptimeTimeTag = `${days}d ${hours}h`
    else if (hours > 0) uptimeTimeTag = `${hours}h ${minutes}m`

    const dynamicUptimeStr = uptimeTimeTag

    res.json({
      ops: {
        uptime: dynamicUptimeStr,
        errors,
        costs: costStats
      }
    })
  })
)

// ─── 6. BÁO CÁO CÁC TRƯỜNG HỢP REVIEW AN TOÀN KHẨN CẤP ───────────────────────
router.get(
  '/safety-logs',
  asyncHandler(async (req, res) => {
    const list = await ConversationModel.find({
      $or: [
        { urgency: 'emergency' },
        { flagged: true }
      ]
    })
    .sort({ createdAt: -1 })
    .limit(50)
    .lean()

    res.json({ logs: list.map(conversationSummary) })
  })
)

// ─── 7. QUẢN LÝ THÀNH VIÊN ──────────────────────────────────────────────────
router.get(
  '/users',
  asyncHandler(async (req, res) => {
    const page = Math.max(1, Number(req.query.page) || 1)
    const limit = Math.min(100, Math.max(1, Math.floor(Number(req.query.limit) || 10)))
    const search = (typeof req.query.search === 'string' ? req.query.search : '').trim().slice(0, 200)

    const filter = {}
    if (search) {
      filter.$or = [
        { name: caseInsensitive(search) },
        { email: caseInsensitive(search) }
      ]
    }

    const skip = (page - 1) * limit
    const total = await UserModel.countDocuments(filter)
    const users = await UserModel.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean()

    res.json({
      users: users.map(toPublicUser),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit)
      }
    })
  })
)

router.patch(
  '/users/:id',
  asyncHandler(async (req, res) => {
    const { id } = req.params
    const { planId, role, resetTokens, status } = req.body ?? {}
    await requireRecentAuthentication(req)
    const existingUser = await UserModel.findOne({ id }).lean()
    if (!existingUser) throw new HttpError(404, 'Account not found.')
    if (status !== undefined && !['active', 'locked', 'disabled'].includes(status)) throw new HttpError(400, 'Invalid account status.')
    if (id === req.userId && ((role && role !== 'admin') || (status && status !== 'active'))) throw new HttpError(400, 'Cannot remove your own administrative access.')
    if (role !== undefined && !['user', 'admin'].includes(role)) throw new HttpError(400, 'Vai trò không hợp lệ.')
    if (planId !== undefined && !['free', 'pro'].includes(planId)) throw new HttpError(400, 'Gói không hợp lệ.')

    const patch = {}
    if (planId !== undefined) patch.planId = planId
    if (role !== undefined) patch.role = role
    if (status !== undefined) patch.status = status
    if (resetTokens === true) patch.tokensUsed = 0

    const updated = await UserModel.findOneAndUpdate(
      { id },
      { $set: patch, ...((role !== undefined || status !== undefined) ? { $inc: { authVersion: 1 } } : {}) },
      { new: true, runValidators: true }
    ).lean()

    if (!updated) throw new HttpError(404, 'Không tìm thấy người dùng.')
    if (role !== undefined || status !== undefined) {
      await revokeAllUserSessions(id)
      await MobileRefreshTokenModel.updateMany({ userId: id, revokedAt: null }, { $set: { revokedAt: new Date() } })
      await recordAccountEvent(id, status !== undefined ? 'account_status_changed' : 'role_changed', { actorId: req.userId })
    }
    if (planId !== undefined && planId !== existingUser.planId) {
      if (planId === 'pro') {
        await SubscriptionModel.findOneAndUpdate({ userId: id, platform: 'development', externalId: 'admin-sandbox:' + id },
          { $set: { productId: 'pro', status: 'active', autoRenew: false, canceledAt: null, startedAt: new Date(), expiresAt: new Date(Date.now() + 30 * 86400000), metadata: { sandbox: true, grantedBy: req.userId } } }, { upsert: true, runValidators: true })
      } else await SubscriptionModel.updateMany({ userId: id, status: 'active' }, { $set: { status: 'canceled', autoRenew: false, canceledAt: new Date() } })
      await syncUserProStatus(id)
      await recordAccountEvent(id, 'subscription_changed', { actorId: req.userId })
    }
    const finalUser = await UserModel.findOne({ id }).lean()
    res.json({ success: true, user: toPublicUser(finalUser) })
  })
)

router.delete(
  '/users/:id',
  asyncHandler(async (req, res) => {
    const { id } = req.params
    if (id === req.userId) {
      throw new HttpError(400, 'Bạn không thể tự xóa tài khoản của chính mình.')
    }
    await requireRecentAuthentication(req)
    // Administrators disable access; only owners run the personal-data deletion flow.
    const result = await UserModel.updateOne({ id }, { $set: { status: 'disabled' }, $inc: { authVersion: 1 } })
    if (result.matchedCount === 0) {
      throw new HttpError(404, 'Không tìm thấy người dùng.')
    }
    await revokeAllUserSessions(id)
    await MobileRefreshTokenModel.updateMany({ userId: id, revokedAt: null }, { $set: { revokedAt: new Date() } })
    await recordAccountEvent(id, 'account_status_changed', { actorId: req.userId })
    res.json({ success: true, status: 'disabled' })
  })
)

// ─── 8. QUẢN LÝ GIAO DỊCH & DOANH THU ──────────────────────────────────────
router.get(
  '/payments',
  asyncHandler(async (req, res) => {
    const page = Math.max(1, Number(req.query.page) || 1)
    const limit = Math.min(100, Math.max(1, Math.floor(Number(req.query.limit) || 10)))
    const status = req.query.status
    const gateway = req.query.gateway

    const filter = {}
    if (status) filter.status = status
    if (gateway) filter.paymentGateway = gateway

    const skip = (page - 1) * limit
    const total = await PaymentModel.countDocuments(filter)
    const list = await PaymentModel.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean()

    const userIds = [...new Set(list.map(p => p.userId))]
    const users = await UserModel.find({ id: { $in: userIds } }).lean()
    const userMap = new Map(users.map(u => [u.id, u]))

    const finalizedList = list.map(payment => ({
      ...toPublicPayment(payment),
      user: userMap.get(payment.userId) ? toPublicUser(userMap.get(payment.userId)) : { name: 'Vãng lai/Đã xóa', email: 'N/A' }
    }))

    res.json({
      payments: finalizedList,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit)
      }
    })
  })
)

// ─── 9. QUẢN LÝ GÓP Ý / PHẢN HỒI ──────────────────────────────────────────
router.get(
  '/feedbacks',
  asyncHandler(async (req, res) => {
    const page = Math.max(1, Number(req.query.page) || 1)
    const limit = Math.min(100, Math.max(1, Math.floor(Number(req.query.limit) || 10)))
    const status = req.query.status
    const category = req.query.category
    const search = (typeof req.query.search === 'string' ? req.query.search : '').trim().slice(0, 200)

    const filter = {}
    if (status) filter.status = status
    if (category) filter.category = category
    if (search) {
      filter.$or = [
        { userName: caseInsensitive(search) },
        { userEmail: caseInsensitive(search) },
        { content: caseInsensitive(search) }
      ]
    }

    const skip = (page - 1) * limit
    const total = await FeedbackModel.countDocuments(filter)
    const list = await FeedbackModel.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean()

    // Lấy thông tin user cho các feedback có userId
    const userIds = [...new Set(list.filter(f => f.userId).map(f => f.userId))]
    const users = await UserModel.find({ id: { $in: userIds } }).lean()
    const userMap = new Map(users.map(u => [u.id, u]))

    const finalizedList = list.map(f => {
      const fbId = f._id ? f._id.toString() : (f.id || '')
      return {
        ...f,
        id: fbId,
        userId: f.isAnonymous ? undefined : f.userId,
        user: !f.isAnonymous && f.userId && userMap.get(f.userId) ? { id: f.userId, name: userMap.get(f.userId).name, email: userMap.get(f.userId).email } : null,
        metadata: undefined,
      }
    })

    res.json({
      feedbacks: finalizedList,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit)
      }
    })
  })
)

router.patch(
  '/feedbacks/:id',
  asyncHandler(async (req, res) => {
    const { id } = req.params
    const { status, adminNotes, adminReply } = req.body ?? {}

    const validStatuses = ['new', 'read', 'in_progress', 'resolved', 'closed']
    if (status !== undefined && !validStatuses.includes(status)) throw new HttpError(400, 'Invalid feedback status.')
    for (const value of [adminNotes, adminReply]) if (value !== undefined && value !== null && (typeof value !== 'string' || value.length > 2000)) throw new HttpError(400, 'Feedback reply/notes require at most 2000 text characters.')
    const patch = {}

    if (status && validStatuses.includes(status)) {
      patch.status = status
    }
    if (adminNotes !== undefined) {
      patch.adminNotes = adminNotes
    }
    if (adminReply !== undefined) {
      patch.adminReply = adminReply
      patch.repliedAt = adminReply ? new Date() : null
      patch.replierId = adminReply ? req.userId : null
      patch.replierName = null

      if (adminReply && patch.status === 'new') {
        patch.status = 'in_progress'
      }
    }

    const query = {
      $or: [
        { id },
        { _id: id.match(/^[0-9a-fA-F]{24}$/) ? id : null }
      ]
    }

    const updated = await FeedbackModel.findOneAndUpdate(
      query,
      { $set: patch },
      { new: true, runValidators: true }
    ).lean()

    if (!updated) throw new HttpError(404, 'Không tìm thấy phản hồi.')

    // Lấy lại tên replier
    let finalUpdated = {
      ...updated,
      ...(updated.isAnonymous ? { userId: undefined, userEmail: null } : {}),
      metadata: undefined,
      id: updated.id || updated._id?.toString()
    }
    if (updated.replierId) {
      const replier = await UserModel.findOne({ id: updated.replierId }).lean()
      if (replier) finalUpdated.replierName = replier.name || replier.email || 'Admin'
    }

    res.json({ success: true, feedback: finalUpdated })
  })
)

router.delete(
  '/feedbacks/:id',
  asyncHandler(async (req, res) => {
    const { id } = req.params
    const query = {
      $or: [
        { id },
        { _id: id.match(/^[0-9a-fA-F]{24}$/) ? id : null }
      ]
    }
    const result = await FeedbackModel.deleteOne(query)
    if (result.deletedCount === 0) {
      throw new HttpError(404, 'Không tìm thấy phản hồi.')
    }
    res.json({ success: true })
  })
)

export default router
