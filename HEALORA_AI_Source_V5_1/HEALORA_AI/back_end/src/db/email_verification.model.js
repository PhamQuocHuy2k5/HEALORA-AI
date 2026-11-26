import mongoose from 'mongoose'

const emailVerificationSchema = new mongoose.Schema({
  email: { type: String, required: true, lowercase: true, trim: true, index: true },
  purpose: { type: String, required: true, enum: ['signup', 'password_reset', 'email_verify', 'email_change'] },
  codeHash: { type: String, required: true },
  challengeId: { type: String },
  deliveryState: { type: String, enum: ['pending', 'sent'] },
  lastSentAt: { type: Date },
  pendingName: { type: String, default: null },
  pendingUsername: { type: String, default: null },
  pendingPasswordHash: { type: String, default: null },
  pendingUserId: { type: String },
  pendingAuthVersion: { type: Number },
  pendingConsent: { termsAt: Date, privacyAt: Date, version: String },
  attempts: { type: Number, default: 0 },
  expiresAt: { type: Date, required: true },
}, {
  timestamps: true,
  versionKey: false,
  collection: 'email_verifications',
})

emailVerificationSchema.index({ email: 1, purpose: 1 }, { unique: true })
emailVerificationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 })

export const EmailVerificationModel = mongoose.model('EmailVerification', emailVerificationSchema)
