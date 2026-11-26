import { env } from '../../config/env.js'
import { auditLog } from '../../utils/auditLog.js'
import { streamText } from '../llm/streaming.js'
import { callLLM } from '../llm/llmClient.js'
import { renderSystemPrompt } from '../prompts/promptRegistry.js'
import { computeAdaptiveContext } from '../graphrag/adaptiveContext.js'
import { extractSymptomsFromHistory } from '../graphrag/symptomExtraction.js'
import { formatAdaptiveContext } from '../graphrag/formatContext.js'
import { evaluatePhase } from './phaseEvaluator.js'
import { getSCEState, mergeSCEState, setSCEState } from '../graphrag/sceStateCache.js'
import { getStaticSuggestionReply } from './staticSuggestionReplies.js'
import { detectIntent, streamQuickReply, streamRefusalReply, streamClarificationReply, streamEmergencyReply } from './intentClassifier.js'
import { sanitizeMedicalOutput } from '../../utils/medicalSafety.js'
import { generateLocalReply } from '../rag/localReply.js'

function buildMockReply(_userText, _specialtyId, lang = 'vi') {
  // Development-only diagnostic. Never present mock output as medical advice.
  return lang === 'en'
    ? '[AI unavailable] The local Ollama service is not configured. Start Ollama and pull the models described in docs/LOCAL_AI_SETUP.md. No paid API key is required.'
    : '[AI chưa sẵn sàng] Chưa kết nối được Ollama cục bộ. Hãy khởi động Ollama và tải mô hình theo docs/LOCAL_AI_SETUP.md. Không cần mua API key.'
}

import { getActiveMemoryContext } from '../memory/memoryRetrieval.js'

export const GUEST_CTA = {
  vi: '\n\n---\n💡 **Gợi ý:** [Đăng ký tài khoản miễn phí](#auth/signup) để lưu và quản lý lịch sử trò chuyện của bạn.',
  en: '\n\n---\n💡 **Tip:** [Sign up for free](#auth/signup) to save and manage your conversation history.',
}

export async function generateReply(options) {
  // Hold model tokens until policy filtering is complete: a percentage split
  // across token boundaries must not leak into a streamed response.
  const result = await generateReplyCore({ ...options, onChunk: () => {} })
  result.fullReplyText = sanitizeMedicalOutput(result.fullReplyText, options.lang)
  if (options.signal?.aborted) throw options.signal.reason
  options.onChunk?.(result.fullReplyText)
  return result
}

async function generateReplyCore({ messages, specialtyId, lang = 'vi', isSuggestionDemo = false, suggestionId = null, userId = null, sessionMemoryPaused = false, conversationId = null, onChunk, onStatus, signal }) {
  const isEn = lang === 'en'
  const isGuest = !userId
  const stateKey = userId && conversationId ? `${userId}:${conversationId}` : null
  const performanceMeta = {}
  const measureStage = async (name, operation) => {
    const startedAt = performance.now()
    try {
      return await operation()
    } finally {
      performanceMeta[name] = Math.round(performance.now() - startedAt)
    }
  }

  const userMessages = messages.filter((m) => m.role === 'user')
  const lastUserText = userMessages.at(-1)?.content || ''
  const intent = await detectIntent(lastUserText, lang, { messages })

  if (intent.type === 'quick') {
    const fullReplyText = await streamQuickReply(lang, intent.subtype, onChunk, signal)
    return { fullReplyText, memoriesUsed: [], performanceMeta: { intent: 'quick', subtype: intent.subtype } }
  }
  if (intent.type === 'unclear') {
    const fullReplyText = await streamClarificationReply(lang, onChunk, signal)
    return { fullReplyText, memoriesUsed: [], performanceMeta: { intent: 'unclear' } }
  }
  if (intent.type === 'emergency') {
    const fullReplyText = await streamEmergencyReply(lang, onChunk, signal)
    return { fullReplyText, memoriesUsed: [], performanceMeta: { intent: 'emergency', urgentSafetyPath: true } }
  }
  if (intent.type === 'refusal') {
    const fullReplyText = await streamRefusalReply(lang, onChunk, signal)
    return { fullReplyText, memoriesUsed: [], performanceMeta: { intent: 'refusal' } }
  }

  // Route conversational turns before retrieval. Local RAG is one optional
  // context source, not a mandatory path for greetings or ordinary questions.
  if (env.ragProvider === 'local' || ['general_health', 'third_party', 'conversation'].includes(intent.type)) {
    const memoryContext = userId && !sessionMemoryPaused
      ? await getActiveMemoryContext(userId, lastUserText)
      : { promptBlock: '', memoriesUsed: [] }
    return generateLocalReply({ messages, lang, intent, memoryContext, onStatus, signal })
  }
  // 1. Static suggestions only for logged-in users
  const staticSuggestionReply = (!isGuest && specialtyId === 'health_consultation')
    ? getStaticSuggestionReply(suggestionId, lang)
    : null
  if (staticSuggestionReply) {
    const fullReplyText = await streamText(staticSuggestionReply, onChunk, signal, {
      thinkingDelayMs: 600,
      tokenDelayMs: 15,
    })
    return { fullReplyText, memoriesUsed: [], performanceMeta: { staticSuggestionReply: true } }
  }

  // ── INTENT-BASED ROUTING ──────────────────────────────────────────────────────
  onStatus?.('intake')

  // No configured LLM provider: hard error in production; dev-only mock via flag
  if (!env.llmApiKey) {
    const msg = '[generateReply] AI backend is not configured. Check AI_PROVIDER and Ollama availability.'
    if (env.isProd) {
      console.error(msg)
      throw new Error('AI service is not configured. Please contact the administrator.')
    }
    console.warn(msg)
    const lastUser = [...messages].reverse().find(m => m.role === 'user')
    const fullReplyText = await streamText(buildMockReply(lastUser?.content ?? '', specialtyId, lang), onChunk, signal)
    return { fullReplyText, memoriesUsed: [], performanceMeta }
  }

  // ── GUEST MODE: Basic LLM response without Enhanced GraphRAG / Knowledge Graph / Memory ──
  if (isGuest) {
    onStatus?.('composing')
    const guestSystemPrompt = isEn
      ? `You are HEALORA AI, an assistant providing general health reference information, not a doctor or diagnostic service.
Be clear, empathetic and careful. Never diagnose, rank diseases, prescribe treatment or claim certainty. Ask only relevant follow-up questions and recommend professional care when appropriate.`
      : `Bạn là HEALORA AI, trợ lý cung cấp thông tin sức khỏe tham khảo, không phải bác sĩ hay hệ thống chẩn đoán.
Hãy trả lời rõ ràng, đồng cảm và thận trọng. Không chẩn đoán, xếp hạng bệnh, kê đơn hoặc khẳng định chắc chắn. Chỉ hỏi thêm những thông tin liên quan và khuyến nghị gặp chuyên gia y tế khi phù hợp.`

    const chatMessages = [
      { role: 'system', content: guestSystemPrompt },
      ...messages,
    ]

    const baseReplyText = await measureStage('answerGenerationMs', () => callLLM({
      messages: chatMessages,
      model: env.openrouterModelChat,
      stream: true,
      maxTokens: 1200,
      onChunk,
      signal,
    }))

    const ctaText = isEn ? GUEST_CTA.en : GUEST_CTA.vi
    await streamText(ctaText, onChunk, signal, {
      thinkingDelayMs: 80,
      tokenDelayMs: 10,
    })

    const fullReplyText = (baseReplyText || '') + ctaText
    return {
      fullReplyText,
      memoriesUsed: [],
      performanceMeta: { isGuest: true, modelMode: 'basic_llm' },
    }
  }

  // TRUE ADAPTIVE GRAPHRAG for Health Consultation specialty (LOGGED-IN USERS ONLY)
  if (specialtyId === 'health_consultation' || specialtyId === 'pediatrics') {
    let adaptiveCtx = null
    let sceResult = null
    let memoryPromptBlock = ''
    let memoriesUsed = []
    
    try {
      const userMessageCount = messages.filter((message) => message.role === 'user').length
      
      // OPTIMIZATION: Parallelize independent operations that don't depend on each other
      const [firstCtx, previousSCE, memRes] = await Promise.all([
        measureStage('loadSymptomCatalogMs', () => computeAdaptiveContext(new Set(), new Set())),
        specialtyId === 'health_consultation' ? getSCEState(stateKey, userMessageCount) : Promise.resolve(null),
        userId && !sessionMemoryPaused 
          ? measureStage('memoryRetrievalMs', () => getActiveMemoryContext(userId, lastUserText))
          : Promise.resolve({ promptBlock: '', memoriesUsed: [] })
      ])
      
      if (memRes) {
        memoryPromptBlock = memRes.promptBlock
        memoriesUsed = memRes.memoriesUsed
      }
      
      // INCREMENTAL EXTRACTION: Only extract from new messages if we have previous SCE state
      const messagesForExtraction = previousSCE
        ? [messages.filter((message) => message.role === 'user').at(-1)]
        : messages
      
      auditLog('SCE_EXTRACTION', 'Info', 
        `Extracting SCE from ${messagesForExtraction.length} message(s) - ${previousSCE ? 'incremental' : 'full'} mode`)
      
      onStatus?.('extracting')
      const extractedSCE = await measureStage('symptomExtractionMs', () =>
        extractSymptomsFromHistory(messagesForExtraction, firstCtx.allSymptoms, lang),
      )
      sceResult = previousSCE ? mergeSCEState(previousSCE, extractedSCE) : extractedSCE
      if (specialtyId === 'health_consultation') {
        await setSCEState(stateKey, userMessageCount, sceResult)
      }
      onStatus?.('graph_query')
      adaptiveCtx = await measureStage('graphRankingMs', () => computeAdaptiveContext(sceResult))
    } catch (err) {
      auditLog('Adaptive GraphRAG', 'Error', err.message, 'error')
      throw err
    }

    const hasAge = !!(sceResult?.demographics?.age)
    const hasSex = !!(sceResult?.demographics?.sex)
    const checklistStatus = {
      hasAge,
      hasSex,
      hasAgeSex: hasAge && hasSex,
      hasDuration: !!(sceResult?.temporal?.durationValue),
      hasSeverity: !!(sceResult?.symptoms?.some(s => s.status === 'positive' && s.attributes?.severity))
    }

    const userMessages = messages.filter((m) => m.role === 'user')
    const turnCount = userMessages.length

    onStatus?.('evaluating')
    const phaseInfo = evaluatePhase({ checklistStatus, sceResult, turnCount, isSuggestionDemo })
    const phase = phaseInfo.phase

    const adaptiveText = adaptiveCtx
      ? formatAdaptiveContext(adaptiveCtx, lang)
      : (isEn ? '*[No graph data yet — please ask for symptoms]*' : '*[Chưa có dữ liệu đồ thị — hãy hỏi triệu chứng ban đầu]*')

    let systemPrompt = renderSystemPrompt(specialtyId, lang, {
      checklistStatus,
      phase,
      ADAPTIVE_CONTEXT: adaptiveText
    })

    if (memoryPromptBlock) {
      systemPrompt += `\n\n${memoryPromptBlock}`
    }

    const chatMessages = [
      { role: 'system', content: systemPrompt },
      ...messages
    ]

    onStatus?.('composing')
    const maxTokens = phase === 1 ? 800 : 2500
    const fullReplyText = await measureStage('answerGenerationMs', () => callLLM({
      messages: chatMessages,
      model: env.openrouterModelChat,
      stream: true,
      maxTokens,
      onChunk,
      signal
    }))

    return { fullReplyText, memoriesUsed, performanceMeta }
  }

  // Other specialties (General, Dermatology, Nutrition)
  let memoryPromptBlock = ''
  let memoriesUsed = []
  
  if (userId && !sessionMemoryPaused) {
    try {
      const lastUserText = [...messages].reverse().find(m => m.role === 'user')?.content || ''
      const memRes = await measureStage('memoryRetrievalMs', () => getActiveMemoryContext(userId, lastUserText))
      memoryPromptBlock = memRes.promptBlock
      memoriesUsed = memRes.memoriesUsed
    } catch (e) {
      console.error('[GenerateReply] Memory retrieval error:', e)
    }
  }
  
  let systemPrompt = renderSystemPrompt(specialtyId, lang, {})
  if (memoryPromptBlock) {
    systemPrompt += `\n\n${memoryPromptBlock}`
  }

  const chatMessages = [
    { role: 'system', content: systemPrompt },
    ...messages
  ]
  onStatus?.('composing')
  const fullReplyText = await measureStage('answerGenerationMs', () => callLLM({
    messages: chatMessages,
    model: null,
    stream: true,
    maxTokens: 1500,
    onChunk,
    signal
  }))

  return { fullReplyText, memoriesUsed, performanceMeta }
}

export function estimateTokens(text) {
  return text ? Math.ceil(text.length / 4) : 0
}
