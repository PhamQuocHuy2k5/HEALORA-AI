import mongoose from 'mongoose'
import { AccountEventModel } from '../../db/account_event.model.js'
export async function recordAccountEvent(userId, action, { actorId = userId, fields = [], kind } = {}) {
  if (mongoose.connection.readyState !== 1 && process.env.NODE_ENV === 'test') return
  await AccountEventModel.create({ userId, actorId, action, meta: { fields, kind } })
}
