import { Router } from 'express'
import { randomUUID } from 'node:crypto'
import { asyncHandler } from '../utils/asyncHandler.js'
import { HttpError } from '../utils/httpError.js'
import { validateMessages, validateConversationMetadata, validateConversationTitle } from './chatPayloadValidation.js'
export { validateMessages } from './chatPayloadValidation.js'
import { attachUserIfPresent, requireAuth } from '../middleware/auth.js'
import {
  guestChatLimiter,
  memberChatLimiter,
  chatTitleLimiter,
  chatGeneralLimiter,
} from '../middleware/rateLimiters.js'
import { generateReply, estimateTokens } from '../services/chat/generateReply.js'
import { generateSmartTitle } from '../services/chat/generateSmartTitle.js'
import { incrementUsage, reserveUsage, findUserById } from '../db/usersRepo.js'
import { getPlan } from '../config/plans.js'
import { ConversationModel } from '../db/conversation.model.js'
import { SystemLogModel } from '../db/systemLog.model.js'
import { runMemoryExtractionPass } from '../services/memory/memoryExtractor.js'
import { settleMonthlyUsage } from '../services/usage.js'

const router = Router()
const MAX_OUTPUT_TOKENS = 2500

/** Low-cardinality internal failure category; never includes prompt or provider response text. */
export function classifyChatFailure(error) {
  if (error?.name === 'AbortError' || error?.message === 'aborted') return 'request_aborted'
  if (error?.name === 'TimeoutError' || error?.code === 'ETIMEDOUT') return 'upstream_timeout'
  const upstreamStatus = /^LLM endpoint returned HTTP (\d{3})\.$/.exec(String(error?.message || ''))
  if (upstreamStatus) return `upstream_http_${upstreamStatus[1]}`
  if (error?.message === 'LLM provider returned an error.') return 'upstream_provider_error'
  if (error?.message === 'Ollama returned an empty answer.') return 'empty_generation'
  if (error?.message === 'Ollama did not return a safe grounded answer.') return 'unsafe_generation'
  if (error?.name === 'TypeError' || error?.code === 'ECONNREFUSED' || error?.code === 'ECONNRESET') return 'upstream_transport_error'
  return 'internal_error'
}

export async function reserveChatQuota(userId, messages) {
  if (!userId) return null

  const user = await findUserById(userId)
  if (!user) throw new HttpError(401, 'Phiên đăng nhập không còn hợp lệ.')

  const plan = getPlan(user.planId)
  const inputTokens = estimateTokens(messages.map((message) => message.content).join('')) + 3200
  const reservedTokens = inputTokens + MAX_OUTPUT_TOKENS
  const updatedUser = await reserveUsage(userId, plan.tokenLimit, reservedTokens)

  if (!updatedUser) {
    throw new HttpError(429, 'Bạn đã sử dụng hết hạn mức AI của gói hiện tại. Vui lòng nâng cấp hoặc chờ chu kỳ tiếp theo.')
  }

  return { inputTokens, reservedTokens, reservation: updatedUser }
}

// Endpoint tự động tạo tiêu đề ChatGPT (2-4 từ súc tích) dựa trên ý chính câu thoại
router.post(
  '/generate-title',
  chatTitleLimiter,
  asyncHandler(async (req, res) => {
    const { text, lang } = req.body ?? {}
    if (typeof text !== 'string' || !text.trim() || text.length > 1000) {
      throw new HttpError(400, 'Title input must be between 1 and 1000 characters.')
    }
    const title = await generateSmartTitle(text, lang || 'vi')
    res.json({ title })
  })
)

// Chat works for guests too (no requireAuth) — attachUserIfPresent identifies user
router.post(
  '/',
  attachUserIfPresent,
  guestChatLimiter,
  memberChatLimiter,
  asyncHandler(async (req, res) => {
    const { messages, specialtyId, lang, isSuggestionDemo, suggestionId, sessionMemoryPaused, conversationId } = req.body ?? {}
    // validateMessages đã bao phủ kiểm tra mảng rỗng / định dạng / giới hạn độ dài.
    validateMessages(messages)
    if (typeof specialtyId !== 'string' || !specialtyId) {
      throw new HttpError(400, 'Thiếu specialtyId.')
    }
    if (!['health_consultation', 'pediatrics', 'general', 'dermatology', 'nutrition'].includes(specialtyId) ||
        (lang !== undefined && !['vi', 'en'].includes(lang)) ||
        (conversationId !== undefined && (typeof conversationId !== 'string' || !conversationId.trim() || conversationId.length > 100))) {
      throw new HttpError(400, 'Invalid specialty, language or conversation identifier.')
    }

    const quotaReservation = await reserveChatQuota(req.userId, messages)

    const controller = new AbortController()
    res.on('close', () => {
      if (!res.writableEnded) controller.abort()
    })

    req.socket.setKeepAlive(true)
    req.socket.setTimeout(0)

    // CRITICAL: Headers to force streaming (disable all buffering)
    res.setHeader('Content-Type', 'text/plain; charset=utf-8')
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate, no-transform')
    res.setHeader('X-Accel-Buffering', 'no') // Nginx
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Transfer-Encoding', 'chunked')
    res.setHeader('Connection', 'keep-alive')
    // Prevent proxy/gateway compression to avoid buffering
    res.setHeader('X-Accel-Encoding', 'identity')
    res.setHeader('Content-Encoding', 'identity')
    
    // Flush headers immediately to force streaming start
    res.flushHeaders()

    let full = ''
    let memoriesUsed = []
    let performanceMeta = {}
    let chatCompleted = false
    const start = performance.now()
    try {
      const replyRes = await generateReply({
        messages,
        specialtyId,
        lang: lang || 'vi',
        isSuggestionDemo: !!isSuggestionDemo,
        suggestionId: typeof suggestionId === 'string' ? suggestionId : null,
        userId: req.userId || null,
        sessionMemoryPaused: !!sessionMemoryPaused,
        conversationId: specialtyId === 'health_consultation' ? conversationId || null : null,
        signal: controller.signal,
        onChunk: (chunk) => {
          res.write(chunk)
          if (typeof res.flush === 'function') res.flush()
        },
        onStatus: (stageKey) => {
          res.write(`__STATUS__:${stageKey}\n`)
          if (typeof res.flush === 'function') res.flush()
        },
      })

      full = replyRes.fullReplyText || ''
      memoriesUsed = replyRes.memoriesUsed || []
      performanceMeta = replyRes.performanceMeta || {}
      chatCompleted = true

      if (memoriesUsed.length > 0) {
        res.write(`\n__MEMORIES_USED__:${JSON.stringify(memoriesUsed)}\n`)
      }

      const durationMs = Math.round(performance.now() - start)
      
      const messagesText = messages.reduce((acc, m) => acc + (m.content || ''), '')
      const inputTokens = quotaReservation?.inputTokens ?? estimateTokens(messagesText) + 3200
      const outputTokens = estimateTokens(full)
      const totalTokens = inputTokens + outputTokens
      // Local Ollama has no metered API charge; do not show invented API costs.
      const costUsd = process.env.AI_PROVIDER === 'gateway'
        ? (inputTokens * 0.000075 / 1000) + (outputTokens * 0.0003 / 1000)
        : 0

      const log = new SystemLogModel({
        id: randomUUID(),
        type: 'perf',
        message: `Phản hồi AI thành công trong ${durationMs}ms`,
        meta: {
          userId: req.userId || 'guest',
          specialtyId,
          durationMs,
          inputTokens,
          outputTokens,
          totalTokens,
          tokenMeasurement: 'estimated_chars_plus_context_allowance',
          costUsd,
          ...performanceMeta,
          lang: lang || 'vi'
        }
      })
      await log.save()

    } catch (err) {
      const isAbort = err.name === 'AbortError' || err.message === 'aborted' || controller.signal.aborted
      if (!isAbort) {
        // Do not expose provider, network, or infrastructure errors to users.
        console.error('[API CHAT Error]', {
          name: err.name || 'Error',
          code: err.code || null,
          message: String(err.message || 'Unknown error').slice(0, 500),
        })
        // The stream is already committed as HTTP 200. Send a control status so
        // the client can discard any partial assistant text and show an error
        // outside the conversation instead of storing infrastructure output.
        if (!chatCompleted && !res.writableEnded) res.write('\n__STATUS__:error\n')
        
        const logErr = new SystemLogModel({
          id: randomUUID(),
          type: 'error',
          message: 'AI chat request failed; see local server diagnostics.',
          meta: {
            userId: req.userId || 'guest',
            specialtyId,
            error: err.name || 'UnknownError',
            errorKind: classifyChatFailure(err),
          }
        })
        await logErr.save()
      }
    }

    if (req.userId) {
      const lastUserMessage = [...messages].reverse().find((m) => m.role === 'user')
      const tokens = quotaReservation
        ? quotaReservation.inputTokens + estimateTokens(full)
        : estimateTokens(lastUserMessage?.content ?? '') + estimateTokens(full)
      if (quotaReservation) {
        const finalUsage = chatCompleted ? tokens : 0
        await settleMonthlyUsage(req.userId, quotaReservation.reservation, finalUsage)
        if (finalUsage) await incrementUsage(req.userId, finalUsage)
      } else if (chatCompleted) {
        await incrementUsage(req.userId, tokens)
      }

      if (chatCompleted && !sessionMemoryPaused && full) {
        setImmediate(async () => {
          try {
            await runMemoryExtractionPass({
              userId: req.userId,
              conversationId: conversationId || randomUUID(),
              messages: [...messages, { role: 'assistant', content: full }],
            })
          } catch (passErr) {
            console.error('[Background Memory Extraction] Error (isolated):', passErr)
          }
        })
      }
    }

    res.end()
  }),
)

// Get all conversations for the logged-in user
router.get(
  '/conversations',
  requireAuth,
  chatGeneralLimiter,
  asyncHandler(async (req, res) => {
    const list = await ConversationModel.find({ userId: req.userId })
      .sort({ createdAt: -1 })
      .lean()
    res.json({ conversations: list })
  })
)

// Conversations are server-side data and must always be owned by an account.
router.post(
  '/conversations',
  requireAuth,
  chatGeneralLimiter,
  asyncHandler(async (req, res) => {
    const { id, title, specialtyId, messages, lang, responseTimeMs, symptomsMatched } = req.body ?? {}
    validateConversationMetadata(req.body)
    validateMessages(messages)

    const existing = await ConversationModel.findOne({ id }).select({ userId: 1 }).lean()
    if (existing && existing.userId !== req.userId) {
      throw new HttpError(404, 'Conversation not found.')
    }

    const emergencyKeywords = ['cấp cứu', 'khẩn cấp', 'nguy hiểm', 'bác sĩ ngay', 'nhập viện', 'tử vong', 'dữ dội', 'đau nhói ngực', 'khó thở', 'emergency', 'hospit']
    const warningKeywords = ['theo dõi', 'chú ý', 'bác sĩ', 'khám', 'sớm', 'watch out', 'see a doctor', 'consult']
    
    let urgency = 'normal'
    for (const m of messages) {
      if (m.role === 'assistant') {
        const contentLower = m.content.toLowerCase()
        if (emergencyKeywords.some(k => contentLower.includes(k))) {
          urgency = 'emergency'
          break
        } else if (warningKeywords.some(k => contentLower.includes(k))) {
          urgency = 'warning'
        }
      }
    }

    const formattedMessages = messages.map((m, idx) => ({
      id: typeof m.id === 'string' && m.id.trim() ? m.id : `${Date.now()}_${idx}`,
      role: m.role || 'user',
      content: m.content || '',
    }))

    const conversation = await ConversationModel.findOneAndUpdate(
      { id, userId: req.userId },
      {
        $set: {
          userId: req.userId,
          title: title.trim().slice(0, 200),
          specialtyId,
          messages: formattedMessages,
          urgency,
          lang: lang || 'vi',
          isGuest: false,
          responseTimeMs: responseTimeMs || 0,
          symptomsMatched: symptomsMatched || []
        }
      },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    ).lean()

    res.json({ conversation })
  })
)

router.patch(
  '/conversations/:id/title',
  requireAuth,
  chatGeneralLimiter,
  asyncHandler(async (req, res) => {
    const title = validateConversationTitle(req.body?.title)
    const conversation = await ConversationModel.findOneAndUpdate(
      { id: req.params.id, userId: req.userId },
      { $set: { title } },
      { new: true },
    ).select({ id: 1, title: 1 }).lean()
    if (!conversation) throw new HttpError(404, 'Conversation not found.')
    res.json({ conversation })
  })
)

// Delete a conversation
router.delete(
  '/conversations/:id',
  requireAuth,
  chatGeneralLimiter,
  asyncHandler(async (req, res) => {
    const { id } = req.params
    const result = await ConversationModel.deleteOne({ id, userId: req.userId })
    if (result.deletedCount === 0) {
      throw new HttpError(404, 'Không tìm thấy cuộc hội thoại hoặc không có quyền xóa.')
    }
    res.json({ ok: true })
  })
)

export default router
