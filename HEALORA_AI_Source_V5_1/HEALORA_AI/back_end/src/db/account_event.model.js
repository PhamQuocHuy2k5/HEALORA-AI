import mongoose from 'mongoose'
import { randomUUID } from 'node:crypto'
const schema = new mongoose.Schema({
  id: { type: String, default: randomUUID, unique: true },
  userId: { type: String, required: true, index: true },
  actorId: { type: String },
  action: { type: String, required: true, enum: ['login', 'logout', 'session_refreshed', 'sessions_revoked', 'password_changed', 'email_changed', 'profile_updated', 'account_status_changed', 'role_changed', 'subscription_changed', 'admin_conversation_view'] },
  meta: { fields: [String], kind: String },
  createdAt: { type: Date, default: Date.now },
}, { versionKey: false, collection: 'account_events' })
schema.index({ createdAt: 1 }, { expireAfterSeconds: 90 * 86400 })
export const AccountEventModel = mongoose.model('AccountEvent', schema)
