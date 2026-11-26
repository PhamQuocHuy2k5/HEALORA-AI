import { Router } from 'express'
import crypto from 'node:crypto'
import { FeedbackModel } from '../db/feedback.model.js'
import { UserModel } from '../db/user.model.js'
import { asyncHandler } from '../utils/asyncHandler.js'
import { HttpError } from '../utils/httpError.js'
import { requireAuth } from '../middleware/auth.js'
import { ConversationModel } from '../db/conversation.model.js'
import { saveResponseRating } from '../db/responseRating.js'
import { accountGeneralLimiter } from '../middleware/rateLimiters.js'
import { env } from '../config/env.js'

const router = Router()

router.post('/response', requireAuth, accountGeneralLimiter, asyncHandler(async (req, res) => {
  const { conversationId, messageId, rating } = req.body ?? {}
  if (![conversationId, messageId].every(value => typeof value === 'string' && value.length > 0 && value.length <= 128) ||
      !['helpful', 'not_helpful'].includes(rating)) throw new HttpError(400, 'Đánh giá câu trả lời không hợp lệ.')
  const conversation = await ConversationModel.findOne({ id: conversationId, userId: req.userId,
    messages: { $elemMatch: { id: messageId, role: 'assistant' } } }).select('id').lean()
  if (!conversation) throw new HttpError(404, 'Chưa tìm thấy câu trả lời đã lưu của bạn. Vui lòng thử lại sau.')
  const feedback = await saveResponseRating({ userId: req.userId, conversationId, messageId, rating })
  res.json({ success: true, rating: feedback.responseRating })
}))

// Pseudonymize client metadata: we only need abuse dedup, not the raw PII,
// so store a salted hash instead of the plain IP address (ND13-friendly).
const IP_HASH_SALT = process.env.FEEDBACK_IP_SALT || crypto.createHmac('sha256', env.jwtSecret).update('healora:feedback-ip:v1').digest('hex')
function hashIp(ip) {
  if (!ip) return null
  return crypto.createHash('sha256').update(`${IP_HASH_SALT}:${ip}`).digest('hex').slice(0, 32)
}

// ─── USER ROUTES ────────────────────────────────────────────────────────────

// POST /api/feedback — Gửi góp ý (yêu cầu đăng nhập)
router.post(
  '/',
  requireAuth,
  accountGeneralLimiter,
  asyncHandler(async (req, res) => {
    const { content, category, priority, isAnonymous } = req.body ?? {}

    if (typeof content !== 'string' || !content.trim()) {
      throw new HttpError(400, 'Nội dung phản hồi không được để trống.')
    }
    if (content.trim().length > 2000) {
      throw new HttpError(400, 'Nội dung phản hồi không được vượt quá 2000 ký tự.')
    }
    if (!category || !['bug', 'feature', 'question', 'complaint', 'other', 'help'].includes(category)) {
      throw new HttpError(400, 'Loại phản hồi không hợp lệ.')
    }

    // Lấy thông tin user từ DB
    const user = await UserModel.findOne({ id: req.userId }).lean()
    if (!user) {
      throw new HttpError(404, 'Không tìm thấy tài khoản.')
    }

    const doAnonymous = isAnonymous === true
    const feedback = new FeedbackModel({
      userId: req.userId,
      userName: doAnonymous ? 'Khách ẩn danh' : (user.name || user.email || 'Người dùng'),
      userEmail: doAnonymous ? null : (user.email || null),
      content: content.trim(),
      category,
      isAnonymous: doAnonymous,
      priority: ['low', 'medium', 'high', 'urgent'].includes(priority) ? priority : 'medium',
      status: 'new',
      metadata: {
        ipHash: hashIp(req.ip || req.connection?.remoteAddress),
        userAgent: req.get('User-Agent') || null,
      },
    })
    feedback.id = feedback._id.toString()

    await feedback.save()

    return res.status(201).json({
      success: true,
      message: 'Gửi phản hồi thành công! Cảm ơn bạn đã đóng góp ý kiến.',
      feedback: {
        id: feedback.id,
        category: feedback.category,
        status: feedback.status,
        createdAt: feedback.createdAt,
        adminReply: feedback.adminReply,
        repliedAt: feedback.repliedAt,
      },
    })
  }),
)

// GET /api/feedback/me — Lịch sử góp ý của user (yêu cầu đăng nhập)
router.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const page = Math.min(100000, Math.max(1, Math.floor(Number(req.query.page) || 1)))
    const limit = Math.min(100, Math.max(1, Math.floor(Number(req.query.limit) || 10)))
    const skip = (page - 1) * limit

    const [feedbacksRaw, total] = await Promise.all([
      FeedbackModel.find({ userId: req.userId })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(Number(limit))
        .lean(),
      FeedbackModel.countDocuments({ userId: req.userId }),
    ])

    const feedbacks = feedbacksRaw.map(f => ({
      id: f.id || f._id?.toString(), content: f.content, category: f.category, priority: f.priority,
      status: f.status, isAnonymous: f.isAnonymous, createdAt: f.createdAt, updatedAt: f.updatedAt,
      adminReply: f.adminReply, repliedAt: f.repliedAt, conversationId: f.conversationId,
      messageId: f.messageId, responseRating: f.responseRating,
    }))

    return res.json({
      feedbacks,
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total,
        totalPages: Math.ceil(total / Number(limit)),
      },
    })
  }),
)

export default router
