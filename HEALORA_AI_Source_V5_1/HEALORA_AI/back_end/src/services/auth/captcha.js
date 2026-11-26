import { createHash, createHmac } from 'node:crypto'
import mongoose from 'mongoose'
import { env } from '../../config/env.js'
import { HttpError } from '../../utils/httpError.js'
import { AuthChallengeModel, AuthRiskModel } from '../../db/auth_challenge.model.js'

function failure(status, message, code = 'CAPTCHA_REQUIRED') {
  const error = new HttpError(status, message); error.publicCode = code; return error
}
export function captchaConfigured() {
  return Boolean(env.turnstileSiteKey && env.turnstileSecret && env.turnstileHostnames?.length)
}
export async function verifyCaptcha(token, action, { fetchImpl = fetch, now = Date.now() } = {}) {
  if (!captchaConfigured()) throw failure(503, 'CAPTCHA chưa được cấu hình. Thao tác này hiện chưa khả dụng.', 'CAPTCHA_UNAVAILABLE')
  // Official dummy keys are only permitted in explicitly automated tests.
  if (process.env.NODE_ENV !== 'test' && /^(1x|2x|3x)0{8}/.test(env.turnstileSecret)) throw failure(503, 'CAPTCHA test keys are disabled outside automated tests.', 'CAPTCHA_UNAVAILABLE')
  if (typeof token !== 'string' || !token || token.length > 2048) throw failure(400, 'Vui lòng hoàn tất CAPTCHA.')
  let data
  try {
    const response = await fetchImpl('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret: env.turnstileSecret, response: token }), signal: AbortSignal.timeout(8000),
    })
    if (!response.ok) throw new Error('Unavailable')
    data = await response.json()
  } catch { throw failure(503, 'Không thể xác minh CAPTCHA lúc này.', 'CAPTCHA_UNAVAILABLE') }
  const issued = Date.parse(data.challenge_ts)
  if (data.success !== true || !env.turnstileHostnames.includes(data.hostname) || data.action !== action ||
      !Number.isFinite(issued) || issued > now + 60000 || now - issued > 300000) {
    throw failure(400, 'CAPTCHA không hợp lệ hoặc đã hết hạn. Vui lòng thử lại.', 'CAPTCHA_INVALID')
  }
  try {
    await AuthChallengeModel.create({ digest: createHash('sha256').update(token).digest('hex'), kind: 'captcha', expiresAt: new Date(now + 300000) })
  } catch (error) {
    if (error.code === 11000) throw failure(400, 'CAPTCHA đã được sử dụng. Vui lòng thử lại.', 'CAPTCHA_INVALID')
    throw failure(503, 'Không thể xác minh CAPTCHA lúc này.', 'CAPTCHA_UNAVAILABLE')
  }
}

const testRisk = new Map()
function riskKey(ip) { return createHmac('sha256', env.jwtSecret).update(`auth-risk:${ip || 'unknown'}`).digest('hex') }
export async function loginCaptchaRequired(ip) {
  const key = riskKey(ip)
  if (process.env.NODE_ENV === 'test' && mongoose.connection.readyState !== 1) return (testRisk.get(key) || 0) >= 3
  const risk = await AuthRiskModel.findOne({ key, expiresAt: { $gt: new Date() } }).lean()
  return (risk?.failures || 0) >= 3
}
export async function recordLoginOutcome(ip, success) {
  const key = riskKey(ip)
  if (process.env.NODE_ENV === 'test' && mongoose.connection.readyState !== 1) {
    if (success) testRisk.delete(key); else testRisk.set(key, (testRisk.get(key) || 0) + 1)
    return
  }
  if (success) await AuthRiskModel.deleteOne({ key })
  else {
    const now = new Date()
    await AuthRiskModel.findOneAndUpdate({ key }, [{ $set: {
      failures: { $add: [{ $cond: [{ $gt: ['$expiresAt', now] }, { $ifNull: ['$failures', 0] }, 0] }, 1] },
      expiresAt: new Date(now.getTime() + 900000),
    } }], { upsert: true })
  }
}

// Apply the same mailbox cooldown whether or not an account exists. Otherwise
// a second reset request returning 429 only for existing users is an oracle.
export async function reserveEmailAttempt(email, purpose) {
  const key = createHmac('sha256', env.jwtSecret).update(`otp-send:${purpose}:${email}`).digest('hex')
  try {
    await AuthRiskModel.findOneAndUpdate({ key, $or: [{ expiresAt: { $lte: new Date() } }, { expiresAt: { $exists: false } }] },
      { $set: { failures: 0, expiresAt: new Date(Date.now() + 60000) } }, { upsert: true })
  } catch (error) {
    if (error.code === 11000) throw new HttpError(429, 'Vui lòng chờ 60 giây trước khi yêu cầu mã mới.')
    throw error
  }
}
