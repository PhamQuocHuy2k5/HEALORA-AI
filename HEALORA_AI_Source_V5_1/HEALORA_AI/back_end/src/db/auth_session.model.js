import mongoose from 'mongoose'

const schema = new mongoose.Schema({
  jti: { type: String, required: true, unique: true },
  userId: { type: String, required: true, index: true },
  expiresAt: { type: Date, required: true },
  revokedAt: { type: Date, default: null },
  createdAt: { type: Date, default: Date.now },
  reauthenticatedAt: { type: Date },
  authenticatedAt: { type: Date },
  rememberMe: { type: Boolean, default: false },
  kind: { type: String, enum: ['web', 'mobile'], default: 'web' },
  deviceLabel: { type: String, maxlength: 120, default: null },
}, { versionKey: false, collection: 'auth_sessions' })
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 })
export const AuthSessionModel = mongoose.model('AuthSession', schema)
