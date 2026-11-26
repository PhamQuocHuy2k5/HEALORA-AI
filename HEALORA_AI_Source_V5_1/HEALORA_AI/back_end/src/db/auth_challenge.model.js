import mongoose from 'mongoose'

const challenge = new mongoose.Schema({
  digest: { type: String, required: true, unique: true },
  kind: { type: String, required: true },
  provider: String, purpose: String, userId: String,
  expiresAt: { type: Date, required: true },
}, { versionKey: false, collection: 'auth_challenges' })
challenge.index({ expiresAt: 1 }, { expireAfterSeconds: 0 })
export const AuthChallengeModel = mongoose.model('AuthChallenge', challenge)

const risk = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  failures: { type: Number, default: 0 }, expiresAt: { type: Date, required: true },
}, { versionKey: false, collection: 'auth_risks' })
risk.index({ expiresAt: 1 }, { expireAfterSeconds: 0 })
export const AuthRiskModel = mongoose.model('AuthRisk', risk)
