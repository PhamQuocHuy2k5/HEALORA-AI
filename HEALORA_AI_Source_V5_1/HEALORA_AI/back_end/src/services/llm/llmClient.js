import { env } from '../../config/env.js'
import { auditLog } from '../../utils/auditLog.js'

function getReasoningConfig(modelName) {
  if (
    modelName.includes('gemini-3') ||
    modelName.includes('gemini-2.5') ||
    modelName.includes('deepseek')
  ) {
    return {
      effort: 'low',
      exclude: true
    }
  }
  return undefined
}

/**
 * Executes a streaming or non-streaming LLM request via Ollama or a configured gateway.
 */
export async function callLLM({
  messages,
  model = null,
  stream = false,
  maxTokens = 1500,
  timeoutMs = 35000,
  onChunk = null,
  signal = null
}) {
  const modelName = env.aiProvider === 'ollama' ? env.ollamaChatModel : (model || env.openrouterModel)
  const timeoutSignal = timeoutMs ? AbortSignal.timeout(timeoutMs) : null
  const effectiveSignal = signal && timeoutSignal ? AbortSignal.any([signal, timeoutSignal]) : signal || timeoutSignal

  const response = await fetch(`${env.llmBaseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${env.llmApiKey}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': 'http://localhost:4000',
      'X-Title': 'HEALORA AI'
    },
    body: JSON.stringify({
      model: modelName,
      messages,
      stream,
      max_tokens: maxTokens,
      ...(env.aiProvider === 'ollama' ? {} : { reasoning: getReasoningConfig(modelName) })
    }),
    signal: effectiveSignal
  })

  if (!response.ok) {
    await response.body?.cancel()
    throw new Error(`LLM endpoint returned HTTP ${response.status}.`)
  }

  if (stream) {
    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let fullReply = ''
    let buffer = ''

    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop()
      for (const line of lines) {
        const clean = line.trim()
        if (!clean || clean === 'data: [DONE]') continue
        if (clean.startsWith('data: ')) {
          try {
            const parsed = JSON.parse(clean.slice(6))
            const content = parsed.choices?.[0]?.delta?.content ?? ''
            if (content) {
              fullReply += content
              onChunk?.(content)
            }
          } catch {
            /* ignore incomplete stream lines */
          }
        }
      }
    }
    return fullReply
  } else {
    const data = await response.json()
    if (data.error) {
      throw new Error('LLM provider returned an error.')
    }
    const content = data.choices?.[0]?.message?.content
    if (content === undefined || content === null) {
      auditLog('LLM_TRANSLATION', 'Warning', 'Provider returned no usable message content.', 'warn')
    }
    return content ?? ''
  }
}

/**
 * Executes an LLM call with active failover model fallback.
 */
export async function callLLMWithFailover({
  messages,
  model = null,
  fallbackModel = null,
  maxTokens = 2000,
  timeoutMs = 35000,
  fallbackTimeoutMs = 20000
}) {
  if (!env.llmApiKey) return ''

  const primaryModel = env.aiProvider === 'ollama' ? env.ollamaChatModel : (model || env.openrouterModel)
  const prefix = primaryModel.includes('/') ? primaryModel.split('/')[0] : 'google'
  const defaultFallback = env.aiProvider === 'ollama' ? primaryModel : (fallbackModel || `${prefix}/gemini-2.5-flash`)

  try {
    auditLog('LLM_TRANSLATION', 'Info', `Calling primary model: "${primaryModel}"`)
    return await callLLM({
      messages,
      model: primaryModel,
      stream: false,
      maxTokens,
      timeoutMs
    })
  } catch (err) {
    const isTimeout = err.name === 'TimeoutError' || err.message?.includes('aborted') || err.message?.includes('Timeout')
    auditLog(
      'LLM_TRANSLATION',
      'Warning',
      `Primary model failed (${isTimeout ? 'Timeout' : 'Provider unavailable'}).`,
      'warn'
    )

    if (env.aiProvider === 'ollama') throw err
    try {
      return await callLLM({
        messages,
        model: defaultFallback,
        stream: false,
        maxTokens,
        timeoutMs: fallbackTimeoutMs
      })
    } catch {
      auditLog('LLM_TRANSLATION', 'Error', 'Both configured providers are unavailable.', 'error')
      throw new Error('AI service is temporarily unavailable.')
    }
  }
}
