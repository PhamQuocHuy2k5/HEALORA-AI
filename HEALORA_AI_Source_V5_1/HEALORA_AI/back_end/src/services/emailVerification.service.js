import crypto from 'node:crypto'
import nodemailer from 'nodemailer'
import { EmailVerificationModel } from '../db/email_verification.model.js'
import { env } from '../config/env.js'
import { HttpError } from '../utils/httpError.js'
import { normalizeEmail } from '../utils/accountValidation.js'
import { verificationEmail } from './emailTemplates.js'

export const OTP_TTL_SECONDS = 300
export const OTP_RESEND_SECONDS = 60
const MAX_ATTEMPTS = 5
const invalidCode = () => new HttpError(400, 'Mã xác minh không hợp lệ, đã hết hạn hoặc đã được sử dụng.')

export function assertEmailServiceAvailable() {
  if (!env.smtpHost || !env.smtpUser || !env.smtpPass || !env.smtpFrom || !env.otpSecret || env.otpSecret.length < 32) {
    throw new HttpError(503, 'Xác minh email chưa khả dụng. Cần cấu hình SMTP và OTP_SECRET trên máy chủ.')
  }
}
export function hashOtp(email, purpose, challengeId, code) {
  if (!env.otpSecret || env.otpSecret.length < 32) throw new HttpError(503, 'Xác minh email chưa khả dụng.')
  return crypto.createHmac('sha256', env.otpSecret).update(JSON.stringify([email, purpose, challengeId, code])).digest('hex')
}

export async function issueEmailVerification(email, purpose, pending = {}) {
  assertEmailServiceAvailable()
  if (!['signup', 'password_reset', 'email_verify', 'email_change'].includes(purpose)) throw new HttpError(400, 'Invalid verification purpose.')
  const normalized = normalizeEmail(email)
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0')
  const challengeId = crypto.randomUUID()
  const now = new Date()
  const expiresAt = new Date(now.getTime() + OTP_TTL_SECONDS * 1000)
  try {
    await EmailVerificationModel.findOneAndUpdate({ email: normalized, purpose,
      $or: [{ lastSentAt: { $lte: new Date(now.getTime() - OTP_RESEND_SECONDS * 1000) } }, { lastSentAt: { $exists: false } }],
    }, { $set: {
      challengeId, codeHash: hashOtp(normalized, purpose, challengeId, code), deliveryState: 'pending',
      pendingName: pending.name ?? null, pendingUsername: pending.username ?? null,
      pendingPasswordHash: pending.passwordHash ?? null, attempts: 0, lastSentAt: now, expiresAt,
      pendingUserId: pending.userId, pendingAuthVersion: pending.authVersion, pendingConsent: pending.consent,
    } }, { upsert: true, new: true })
  } catch (error) {
    if (error.code === 11000) throw new HttpError(429, 'Vui lòng chờ 60 giây trước khi yêu cầu mã mới.')
    throw error
  }
  const transport = nodemailer.createTransport({ host: env.smtpHost, port: env.smtpPort, secure: env.smtpSecure,
    auth: { user: env.smtpUser, pass: env.smtpPass }, requireTLS: env.isProd && !env.smtpSecure,
    connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 10000,
  })
  try {
    const result = await transport.sendMail({ from: env.smtpFrom, to: normalized, ...verificationEmail({ code, purpose }) })
    if (!result.accepted?.length || result.rejected?.length) throw new Error('SMTP did not accept delivery.')
    await EmailVerificationModel.updateOne({ email: normalized, purpose, challengeId }, { $set: { deliveryState: 'sent' } })
  } catch {
    await EmailVerificationModel.deleteOne({ email: normalized, purpose, challengeId })
    throw new HttpError(503, 'Không thể gửi mã xác minh lúc này. Vui lòng thử lại sau.')
  } finally { transport.close() }
  return { expiresIn: OTP_TTL_SECONDS, resendAfter: OTP_RESEND_SECONDS }
}

export async function resendSignupVerification(email) {
  assertEmailServiceAvailable()
  const normalized = normalizeEmail(email)
  const previous = await EmailVerificationModel.findOne({ email: normalized, purpose: 'signup' }).lean()
  if (previous?.pendingName && previous.pendingPasswordHash && previous.pendingUsername) {
    return issueEmailVerification(normalized, 'signup', { name: previous.pendingName, username: previous.pendingUsername, passwordHash: previous.pendingPasswordHash, consent: previous.pendingConsent })
  }
  return { expiresIn: OTP_TTL_SECONDS, resendAfter: OTP_RESEND_SECONDS }
}

export async function verifyEmailCode(email, purpose, code) {
  const normalized = normalizeEmail(email)
  if (typeof code !== 'string' || !/^\d{6}$/.test(code)) throw invalidCode()
  const verification = await EmailVerificationModel.findOneAndUpdate({ email: normalized, purpose,
    expiresAt: { $gt: new Date() }, attempts: { $lt: MAX_ATTEMPTS }, deliveryState: 'sent',
  }, { $inc: { attempts: 1 } }, { new: true }).lean()
  if (!verification?.challengeId) throw invalidCode()
  const expected = hashOtp(normalized, purpose, verification.challengeId, code)
  const stored = verification.codeHash
  if (typeof stored !== 'string' || stored.length !== 64 || !crypto.timingSafeEqual(Buffer.from(stored), Buffer.from(expected))) throw invalidCode()
  const consumed = await EmailVerificationModel.findOneAndDelete({ _id: verification._id, challengeId: verification.challengeId,
    codeHash: stored, deliveryState: 'sent', expiresAt: { $gt: new Date() }, attempts: { $lte: MAX_ATTEMPTS },
  }).lean()
  if (!consumed) throw invalidCode()
  return consumed
}
