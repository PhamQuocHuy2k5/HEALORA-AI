/** Offline-friendly development preflight. No third-party dependencies. */
export function readDotEnv(source = '') {
  const vars = {}
  for (const line of source.split(/\r?\n/)) {
    const hit = line.match(/^\s*([A-Z][A-Z0-9_]*)\s*=\s*(.*)\s*$/)
    if (!hit) continue
    const raw = hit[2].trim()
    vars[hit[1]] = raw.replace(/^(['"])(.*)\1$/, '$2')
  }
  return vars
}

export function checkFreeDevelopmentConfig(vars) {
  const issues = []
  if ((vars.NODE_ENV || 'development') === 'production') issues.push('NODE_ENV must be development for academic local testing')
  if ((vars.AI_PROVIDER || 'ollama').toLowerCase() !== 'ollama') issues.push('AI_PROVIDER must be ollama to avoid mandatory paid gateway')
  if ((vars.PAYPAL_MODE || 'sandbox').toLowerCase() !== 'sandbox') issues.push('PAYPAL_MODE must be sandbox')
  if (vars.ALLOW_REAL_PAYMENTS === 'true') issues.push('ALLOW_REAL_PAYMENTS must not be true')
  if (!vars.JWT_SECRET || vars.JWT_SECRET.startsWith('your-') || vars.JWT_SECRET.startsWith('PLACEHOLDER')) issues.push('JWT_SECRET must be a generated non-placeholder value')
  if (!/^[a-f0-9]{64}$/i.test(vars.MEMORY_ENCRYPTION_KEY || '')) issues.push('MEMORY_ENCRYPTION_KEY must contain 64 hexadecimal characters')
  const warnings = []
  if (vars.OPENROUTER_API || vars.NINEROUTER_API) warnings.push('Paid-provider credential is configured; ensure no feature calls it')
  if (vars.SMTP_HOST && !['127.0.0.1', 'localhost', 'mailpit'].includes(vars.SMTP_HOST)) warnings.push('Email is not configured for local Mailpit; third-party SMTP may have limits/cost')
  return { ok: issues.length === 0, issues, warnings }
}

export function checkModelNames(models, chatModel, embeddingModel) {
  const names = Array.isArray(models) ? models.map(m => typeof m === 'string' ? m : (m?.name || m?.model)).filter(Boolean) : []
  const has = name => Boolean(name) && names.some(item => item === name || item === `${name}:latest` || (!name.includes(':') && item.startsWith(`${name}:`)))
  return { chatReady: has(chatModel), embeddingReady: has(embeddingModel) }
}

export async function probeOllama({ baseUrl = 'http://127.0.0.1:11434', chatModel = 'qwen2.5:3b', embeddingModel = 'nomic-embed-text', fetchImpl = fetch }) {
  try {
    const url = new URL('/api/tags', baseUrl)
    if (!['http:', 'https:'].includes(url.protocol)) return { ok: false, reason: 'invalid_url' }
    const resp = await fetchImpl(url, { signal: AbortSignal.timeout(3000) })
    if (!resp.ok) return { ok: false, reason: 'http_error' }
    const body = await resp.json()
    if (!Array.isArray(body.models)) return { ok: false, reason: 'invalid_payload' }
    const result = checkModelNames(body.models, chatModel, embeddingModel)
    return { ok: result.chatReady && result.embeddingReady, ...result }
  } catch {
    return { ok: false, reason: 'unreachable' }
  }
}
