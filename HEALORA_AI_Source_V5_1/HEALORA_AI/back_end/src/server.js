import express from 'express'
import mongoose from 'mongoose'
import cors from 'cors'
import cookieParser from 'cookie-parser'
import path from 'path'
import { fileURLToPath } from 'url'
import { env } from './config/env.js'
import { getTrustProxySetting } from './config/proxyTrust.js'
import { connectDatabase } from './db/mongodb.js'
import { connectRedis, disconnectRedis } from './config/redis.js'
import authRoutes from './routes/auth.routes.js'
import accountRoutes from './routes/account.routes.js'
import chatRoutes from './routes/chat.routes.js'
import paymentRoutes from './routes/payment.routes.js'
import adminRoutes from './routes/admin.routes.js'
import memoriesRoutes from './routes/memories.routes.js'
import feedbackRoutes from './routes/feedback.routes.js'
import monitoringRoutes from './routes/monitoring.routes.js'
import { startBillingScheduler } from './services/billingScheduler.js'
import { getSession, getAllSymptoms } from './services/graphrag/neo4jClient.js'
import { initSymptomVectorIndex } from './services/graphrag/symptomVectorIndex.js'
import { notFoundHandler, errorHandler } from './middleware/errorHandler.js'
import { getClientOriginAllowlist, requestSecurity } from './middleware/requestSecurity.js'
import { ensureUserIndexes } from './db/user.model.js'
import { AuthSessionModel } from './db/auth_session.model.js'
import { AuthChallengeModel, AuthRiskModel } from './db/auth_challenge.model.js'
import { EmailVerificationModel } from './db/email_verification.model.js'
import { UserMemoryModel } from './db/user_memory.model.js'
import { UserMemorySettingsModel } from './db/user_memory_settings.model.js'
import { UsageBucketModel } from './db/usage_bucket.model.js'
import { AccountEventModel } from './db/account_event.model.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

// Database connections are established by startServer() before accepting HTTP traffic.
// Redis is optional and may fall back to an in-memory cache.

// Ensure Redis is closed on shutdown
const shutdown = async (code = 0) => {
  await Promise.all([disconnectRedis(), mongoose.disconnect()])
  process.exit(typeof code === 'number' ? code : 0)
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)

const app = express()

// Never trust arbitrary LAN clients to supply X-Forwarded-For: guest quotas
// are keyed by req.ip. An explicit loopback-only opt-in supports local Nginx.
app.set('trust proxy', getTrustProxySetting())

const clientOrigins = getClientOriginAllowlist(env.clientOrigin, { development: process.env.NODE_ENV === 'development' })
app.use(cors({ origin: clientOrigins, credentials: true }))
app.use(requestSecurity(clientOrigins))
app.use((req, res, next) => {
  // API responses can contain private account, chat and health data.
  // Never allow browser or intermediary caches to retain them.
  if (req.path.startsWith('/api/')) {
    res.setHeader('Cache-Control', 'no-store, private')
    res.setHeader('Pragma', 'no-cache')
  }
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
  // Allow-list everything the SPA actually loads: Google Identity Services
  // (sign-in script + iframe) and PayPal SDK (script, frames, popups).
  // style-src 'unsafe-inline' covers React inline style attributes.
  res.setHeader('Content-Security-Policy', [
    "default-src 'self'",
    "script-src 'self' https://accounts.google.com https://connect.facebook.net https://challenges.cloudflare.com https://www.paypal.com https://www.sandbox.paypal.com",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://ui-avatars.com https://lh3.googleusercontent.com",
    'font-src \'self\' data:',
    "connect-src 'self' https://accounts.google.com https://www.facebook.com https://graph.facebook.com https://challenges.cloudflare.com",
    'frame-src https://accounts.google.com https://www.facebook.com https://challenges.cloudflare.com https://www.paypal.com https://www.sandbox.paypal.com',
    "object-src 'none'",
    "base-uri 'self'",
    "frame-ancestors 'none'",
  ].join('; '))
  next()
})

// PayPal verifies the original byte stream. Its route owns body parsing with
// express.raw(), so the JSON parser must not consume it first.
app.use(express.json({
  limit: '200kb',
  type: (req) => !req.originalUrl.startsWith('/api/payments/paypal/webhook'),
}))
app.use(cookieParser())

app.use('/api/auth', authRoutes)
app.use('/api/account', accountRoutes)
app.use('/api/chat', chatRoutes)
app.use('/api/payments', paymentRoutes)
app.use('/api/admin', adminRoutes)
app.use('/api/memories', memoriesRoutes)
app.use('/api/feedback', feedbackRoutes)
app.use('/api/monitoring', monitoringRoutes)

// Phục vụ tệp tĩnh Frontend trong môi trường Production
if (process.env.NODE_ENV === 'production') {
  const distPath = path.resolve(__dirname, '../../dist')
  app.use(express.static(distPath))
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next()
    res.sendFile(path.join(distPath, 'index.html'))
  })
}

app.use(notFoundHandler)
app.use(errorHandler)

const WARMUP_RETRY_DELAYS_MS = [0, 1000, 2000, 4000, 8000, 15000]

async function warmSymptomVectorIndex() {
  let lastError = null
  for (const delayMs of WARMUP_RETRY_DELAYS_MS) {
    if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs))
    let session
    try {
      session = getSession()
      const symptoms = await getAllSymptoms(session)
      await initSymptomVectorIndex(symptoms)
      console.log('[startup] Symptom vector index warm-up completed.')
      return
    } catch (err) {
      lastError = err
      console.warn(`[startup] Symptom vector index warm-up attempt failed; retrying: ${err.message}`)
    } finally {
      if (session) {
        try { await session.close() } catch (err) {
          console.warn(`[startup] Neo4j session close failed: ${err.message}`)
        }
      }
    }
  }
  console.error('[startup] Symptom vector index warm-up failed after retries:', lastError?.message)
}

async function startServer() {
  // Never serve private account or health APIs before the primary database is connected.
  // connectDatabase() exits on failure; a failed connection must not yield a healthy HTTP server.
  await connectDatabase()
  await Promise.all([ensureUserIndexes(), AuthSessionModel.init(), AuthChallengeModel.init(), AuthRiskModel.init(), EmailVerificationModel.init(), UserMemoryModel.init(), UserMemorySettingsModel.init(), UsageBucketModel.init(), AccountEventModel.init()])

  // Redis is optional; do not block startup if it is unavailable.
  void connectRedis().catch((err) => {
    console.warn(`[startup] Optional Redis initialization failed: ${err.message}`)
  })

  const host = process.env.HOST || '0.0.0.0'
  const server = app.listen(env.port, host, () => {
    console.log(`HEALORA AI backend listening on http://${host}:${env.port}`)
    startBillingScheduler()
    // Optional graph initialization must not crash the primary API.
    if (env.ragProvider === 'neo4j') void warmSymptomVectorIndex().catch((err) => {
      console.error(`[startup] Neo4j warm-up unexpected failure: ${err.message}`)
    })
    else console.log('[startup] Local document RAG selected; Neo4j is not used.')
    if (process.env.NODE_ENV === 'production') {
      console.log('[startup] Production mode — configure production secrets and verify external services.')
    } else if (env.aiProvider === 'ollama') {
      console.log(`[startup] Local Ollama selected (${env.ollamaChatModel}); verify availability at /api/monitoring/ready.`)
    } else if (!env.llmApiKey) {
      console.warn('[startup] External AI gateway is not configured; chat requests may fail.')
    }
  })
  server.on('error', (err) => {
    console.error(`[startup] HTTP listener error: ${err.message}`)
    void shutdown(1)
  })
}

startServer().catch((err) => {
  console.error(`[startup] Fatal startup failure: ${err.message}`)
  process.exitCode = 1
})
