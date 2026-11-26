/** Dependency-free readiness helpers. Do not disclose service URLs or secrets. */
export async function checkOllama({ baseUrl, chatModel, embedModel, fetchImpl = fetch, timeoutMs = 2500 }) {
  try {
    const response = await fetchImpl(`${baseUrl.replace(/\/$/, '')}/api/tags`, {
      signal: AbortSignal.timeout(timeoutMs),
      headers: { Accept: 'application/json' },
    })
    if (!response.ok) return { healthy: false, reason: 'unavailable' }
    const payload = await response.json()
    if (!Array.isArray(payload.models)) return { healthy: false, reason: 'invalid_response' }
    const names = payload.models.map((m) => m.name || m.model).filter(Boolean)
    const hasModel = (model) => names.some((name) => name === model || name.startsWith(`${model}:`))
    const chatReady = hasModel(chatModel)
    const embedReady = hasModel(embedModel)
    return { healthy: chatReady && embedReady, chatModelReady: chatReady, embeddingModelReady: embedReady }
  } catch {
    // Avoid propagating errors that may contain URLs, credentials or network details.
    return { healthy: false, reason: 'unreachable' }
  }
}

export async function checkCoreReadiness({ mongodbConnected, aiProvider, ollamaCheck, ragCheck }) {
  const database = { healthy: Boolean(mongodbConnected) }
  const ai = aiProvider === 'ollama'
    ? await ollamaCheck()
    : { healthy: false, reason: 'external_provider_not_verified' }
  const rag = ragCheck ? await ragCheck() : undefined
  return {
    status: database.healthy && ai.healthy && (!rag || rag.healthy) ? 'ready' : 'not_ready',
    dependencies: { mongodb: database, ai, ...(rag ? { rag } : {}) },
  }
}
