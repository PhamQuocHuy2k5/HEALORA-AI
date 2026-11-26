import crypto from 'node:crypto'
import { FeedbackModel } from './feedback.model.js'

export async function saveResponseRating({ userId, conversationId, messageId, rating }) {
  const filter = { userId, conversationId, messageId }
  const patch = { $set: { responseRating: rating, content: rating === 'helpful' ? 'Đánh giá câu trả lời AI: hữu ích.' : 'Đánh giá câu trả lời AI: chưa hữu ích.' },
    $setOnInsert: { id: crypto.randomUUID(), userId, conversationId, messageId, category: 'other',
      userName: 'Người dùng', isAnonymous: true, priority: 'low', status: 'new' } }
  try { return await FeedbackModel.findOneAndUpdate(filter, patch, { upsert: true, new: true, runValidators: true }).lean() }
  catch (error) {
    if (error.code !== 11000) throw error
    // A concurrent first vote can win the unique index race. Keep one record.
    return FeedbackModel.findOneAndUpdate(filter, { $set: patch.$set }, { new: true, runValidators: true }).lean()
  }
}
