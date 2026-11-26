import 'dotenv/config'
import crypto from 'node:crypto'

// Generates a cryptographically random placeholder string for use in
// env.defaults. We use a fixed-looking hex prefix so security scanners
// can easily flag it, but it is still unique per startup.
const _random = crypto.randomBytes(8).toString('hex')
const PLACEHOLDER_SECRET = `PLACEHOLDER-${_random}`

const isProd = process.env.NODE_ENV === 'production'
const isDevelopment = process.env.NODE_ENV === 'development'
const localDevelopmentOrigins = new Set(['localhost', '127.0.0.1', '[::1]'])
const localSignupFlag = process.env.AUTH_DEV_ALLOW_UNVERIFIED_SIGNUP === 'true'

if (isProd && localSignupFlag) {
  throw new Error('[env] AUTH_DEV_ALLOW_UNVERIFIED_SIGNUP must never be enabled in production.')
}

const configuredClientOrigin = (process.env.CLIENT_ORIGIN || 'http://localhost:5173').trim()
let clientOriginIsLoopback = false
try { clientOriginIsLoopback = localDevelopmentOrigins.has(new URL(configuredClientOrigin).hostname) } catch { /* Invalid origins are rejected by the normal origin policy. */ }

function requireInProd(value, key) {
  if (isProd && (!value || value.startsWith('PLACEHOLDER'))) {
    throw new Error(`[env] Missing required env var in production: ${key}`)
  }
}

export const env = {
  port: Number(process.env.PORT) || 4000,
  clientOrigin: configuredClientOrigin,
  devLocalSignupWithoutVerification: isDevelopment && localSignupFlag && clientOriginIsLoopback,

  get jwtSecret() {
    const val = (process.env.JWT_SECRET || PLACEHOLDER_SECRET).trim()
    if (isProd && val === PLACEHOLDER_SECRET) {
      throw new Error('[env] JWT_SECRET must be set in production.')
    }
    if (!isProd && val === PLACEHOLDER_SECRET) {
      console.warn('[env] WARNING: Using insecure JWT_SECRET placeholder. Set JWT_SECRET in .env for any non-dev deployment.')
    }
    return val
  },

  aiProvider: (process.env.AI_PROVIDER || 'ollama').trim().toLowerCase(),
  ragProvider: (process.env.RAG_PROVIDER || 'local').trim().toLowerCase(),
  ollamaUrl: (process.env.OLLAMA_URL || 'http://127.0.0.1:11434').replace(/\/$/, ''),
  ollamaChatModel: (process.env.OLLAMA_CHAT_MODEL || 'qwen2.5:3b').trim(),
  ollamaEmbeddingModel: (process.env.OLLAMA_EMBED_MODEL || 'nomic-embed-text').trim(),
  get embeddingConfigured() { return this.aiProvider === 'ollama' || !!this.openrouterApiKey },
  ninerouterApi: (process.env.NINEROUTER_API || '').trim(),
  ninerouterUrl: (process.env.NINEROUTER_URL || 'http://ninerouter:20128/v1').trim(),
  get llmApiKey() { return this.aiProvider === 'ollama' ? 'ollama-local' : this.ninerouterApi },
  get llmBaseUrl() {
    if (this.aiProvider === 'ollama') return `${this.ollamaUrl}/v1`
    let url = this.ninerouterUrl
    if (url.includes('http://ninerouter') && process.platform === 'win32') {
      url = url.replace('http://ninerouter', 'http://127.0.0.1')
    }
    return url
  },

  openrouterModel: (process.env.OPENROUTER_MODEL || (process.env.AI_PROVIDER === 'gateway' ? 'gemini/gemini-3.1-flash-lite-preview' : process.env.OLLAMA_CHAT_MODEL || 'qwen2.5:3b')).trim(),
  openrouterModelNer: (process.env.OPENROUTER_MODEL_NER || (process.env.AI_PROVIDER === 'gateway' ? 'gemini/gemini-3.1-flash-lite-preview' : process.env.OLLAMA_CHAT_MODEL || 'qwen2.5:3b')).trim(),
  openrouterModelChat: (process.env.OPENROUTER_MODEL_CHAT || (process.env.AI_PROVIDER === 'gateway' ? 'gemini/gemini-3.1-flash-lite-preview' : process.env.OLLAMA_CHAT_MODEL || 'qwen2.5:3b')).trim(),
  openrouterApiKey: (process.env.OPENROUTER_API || '').trim(),
  openrouterEmbeddingModel: (process.env.OPENROUTER_EMBEDDING_MODEL || 'perplexity/pplx-embed-v1-4b').trim(),
  embeddingSimilarityThreshold: Number(process.env.EMBEDDING_SIMILARITY_THRESHOLD) || 0.35,

  googleClientId: process.env.GOOGLE_CLIENT_ID ? process.env.GOOGLE_CLIENT_ID.trim() : null,
  facebookAppId: (process.env.FACEBOOK_APP_ID || '').trim(),
  facebookAppSecret: (process.env.FACEBOOK_APP_SECRET || '').trim(),
  facebookGraphVersion: (process.env.FACEBOOK_GRAPH_VERSION || '').trim(),
  turnstileSiteKey: (process.env.TURNSTILE_SITE_KEY || '').trim(),
  turnstileSecret: (process.env.TURNSTILE_SECRET_KEY || '').trim(),
  turnstileHostnames: (process.env.TURNSTILE_ALLOWED_HOSTNAMES || '').split(',').map(v => v.trim()).filter(Boolean),
  get otpSecret() { return (process.env.OTP_SECRET || '').trim() },
  cookieSecure: isProd || process.env.COOKIE_SECURE === 'true',
  smtpHost: (process.env.SMTP_HOST || '').trim(),
  smtpPort: Number(process.env.SMTP_PORT) || 587,
  smtpSecure: process.env.SMTP_SECURE === 'true',
  smtpUser: (process.env.SMTP_USER || '').trim(),
  smtpPass: (process.env.SMTP_PASS || '').trim(),
  smtpFrom: (process.env.SMTP_FROM || '').trim(),

  get neo4jUri() {
    let uri = (process.env.NEO4J_URI || '').trim()
    if (!uri) uri = 'bolt://127.0.0.1:7687'
    if (uri.includes('bolt://neo4j') && process.platform === 'win32') {
      uri = uri.replace('bolt://neo4j', 'bolt://127.0.0.1')
    }
    requireInProd(uri.startsWith('PLACEHOLDER') ? '' : uri, 'NEO4J_URI')
    return uri
  },
  get neo4jUsername() {
    const val = (process.env.NEO4J_USERNAME || PLACEHOLDER_SECRET).trim()
    requireInProd(val, 'NEO4J_USERNAME')
    return val
  },
  get neo4jPassword() {
    const val = (process.env.NEO4J_PASSWORD || PLACEHOLDER_SECRET).trim()
    if (isProd && val === PLACEHOLDER_SECRET) {
      throw new Error('[env] NEO4J_PASSWORD must be set in production.')
    }
    if (!isProd && val === PLACEHOLDER_SECRET) {
      console.warn('[env] WARNING: Using insecure Neo4j password placeholder. Set NEO4J_PASSWORD in .env for any non-dev deployment.')
    }
    // Well-known placeholder from docker-compose.yml — refuse it outside dev.
    if (/change[_-]?this[_-]?password/i.test(val)) {
      if (isProd) {
        throw new Error('[env] NEO4J_PASSWORD is still the docker-compose placeholder. Rotate it before deploying.')
      }
      console.warn('[env] WARNING: NEO4J_PASSWORD uses the docker-compose placeholder. Change NEO4J_AUTH before real deployment.')
    }
    return val
  },
  neo4jDatabase: (process.env.NEO4J_DATABASE || 'neo4j').trim(),

  get mongodbUri() {
    const val = (process.env.MONGODB_URI || PLACEHOLDER_SECRET).trim()
    if (isProd && val === PLACEHOLDER_SECRET) {
      throw new Error('[env] MONGODB_URI must be set in production.')
    }
    return val
  },

  umlsApiKey: process.env.UMLS_API_KEY ? process.env.UMLS_API_KEY.trim() : null,

  // Sandbox credentials are optional: the rest of the product must work when
  // no PayPal account is configured. Live payments require explicit opt-in.
  get paypalClientId() {
    return (process.env.PAYPAL_CLIENT_ID || '').trim()
  },
  get paypalClientSecret() {
    return (process.env.PAYPAL_CLIENT_SECRET || '').trim()
  },
  get paypalMode() {
    const mode = (process.env.PAYPAL_MODE || 'sandbox').trim().toLowerCase()
    if (!['sandbox', 'live'].includes(mode)) {
      throw new Error('[env] PAYPAL_MODE must be sandbox or live.')
    }
    if (mode === 'live') {
      if (!isProd || process.env.ALLOW_REAL_PAYMENTS !== 'true') {
        throw new Error('[env] Live payments require NODE_ENV=production and explicit ALLOW_REAL_PAYMENTS=true authorization.')
      }
      const clientId = (process.env.PAYPAL_CLIENT_ID || '').trim()
      const secret = (process.env.PAYPAL_CLIENT_SECRET || '').trim()
      if (!clientId || !secret || /^(your-|replace|placeholder)/i.test(clientId) || /^(your-|replace|placeholder)/i.test(secret)) {
        throw new Error('[env] Live payments require non-placeholder PayPal credentials.')
      }
    }
    return mode
  },
  get paypalApiBase() {
    return this.paypalMode === 'live'
      ? 'https://api-m.paypal.com'
      : 'https://api-m.sandbox.paypal.com'
  },
  get paypalWebhookId() {
    const val = (process.env.PAYPAL_WEBHOOK_ID || '').trim()
    return val
  },

  wChiefComplaint: Number(process.env.W_CHIEF_COMPLAINT) || 1.5,
  wAssociated: Number(process.env.W_ASSOCIATED) || 1.0,
  penaltyMultiplier: Number(process.env.PENALTY_MULTIPLIER) || 0.8,
  confidenceThreshold: Number(process.env.CONFIDENCE_THRESHOLD) || 0.7,

  get memoryEncryptionKey() {
    const val = (process.env.MEMORY_ENCRYPTION_KEY || PLACEHOLDER_SECRET).trim()
    if (isProd && val === PLACEHOLDER_SECRET) {
      throw new Error('[env] MEMORY_ENCRYPTION_KEY must be set in production.')
    }
    if (!isProd && val === PLACEHOLDER_SECRET) {
      console.warn('[env] WARNING: Using insecure memory encryption key placeholder. Set MEMORY_ENCRYPTION_KEY in .env for any non-dev deployment.')
    }
    return val
  },

  memoryMaxPerUser: Number(process.env.MEMORY_MAX_PER_USER) || 500,
  memoryMinConfidence: Number(process.env.MEMORY_MIN_CONFIDENCE) || 0.70,
  memoryTokenBudget: Number(process.env.MEMORY_TOKEN_BUDGET) || 500,

  get redisEnabled() {
    return process.env.REDIS_ENABLED !== 'false'
  },
  get redisUrl() {
    return (process.env.REDIS_URL || 'redis://127.0.0.1:6379').trim()
  },

  enableAuditLogs: process.env.ENABLE_AUDIT_LOGS !== 'false',

  // Expose NODE_ENV for guards elsewhere without importing process
  isProd,
}
