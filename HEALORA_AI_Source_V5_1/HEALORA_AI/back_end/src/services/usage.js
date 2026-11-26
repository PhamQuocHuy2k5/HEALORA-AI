import { randomUUID } from 'node:crypto'
import { UsageBucketModel } from '../db/usage_bucket.model.js'
import { SystemLogModel } from '../db/systemLog.model.js'
export function usagePeriod(now = new Date()) {
  return { period: now.toISOString().slice(0, 7), start: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)),
    resetsAt: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)) }
}
export async function getUsageBucket(userId, now = new Date()) {
  const { period, start, resetsAt } = usagePeriod(now)
  let bucket = await UsageBucketModel.findOne({ userId, period }).lean()
  if (!bucket) {
    // Preserve recorded usage during this additive migration. Never reset the
    // old lifetime counter or guess a monthly baseline from it.
    const [recorded] = await SystemLogModel.aggregate([{ $match: { type: 'perf', 'meta.userId': userId, createdAt: { $gte: start, $lt: resetsAt } } },
      { $group: { _id: null, total: { $sum: '$meta.totalTokens' } } }])
    const baseline = Math.max(0, recorded?.total || 0)
    try { bucket = (await UsageBucketModel.create({ userId, period, used: baseline, baseline, reservations: [] })).toObject() }
    catch (error) { if (error.code !== 11000) throw error; bucket = await UsageBucketModel.findOne({ userId, period }).lean() }
  }
  return { ...bucket, resetsAt }
}
export async function reserveMonthlyUsage(userId, limit, tokens) {
  if (![limit, tokens].every(Number.isSafeInteger) || tokens < 0 || limit < 0) throw new Error('Invalid quota reservation.')
  const { period } = await getUsageBucket(userId), id = randomUUID(), now = new Date()
  const alive = { $filter: { input: { $ifNull: ['$reservations', []] }, as: 'lease', cond: { $gt: ['$$lease.expiresAt', now] } } }
  const updated = await UsageBucketModel.findOneAndUpdate({ userId, period }, [
    { $set: { reservations: alive } },
    { $set: { reservations: { $cond: [
      { $lte: [{ $add: ['$used', { $sum: '$reservations.tokens' }, tokens] }, limit] },
      { $concatArrays: ['$reservations', [{ id, tokens, expiresAt: new Date(Date.now() + 15 * 60000) }]] }, '$reservations'] } } },
  ], { new: true }).lean()
  return updated?.reservations.some(item => item.id === id) ? { id, period, tokens } : null
}
export async function settleMonthlyUsage(userId, reservation, consumed) {
  if (!Number.isSafeInteger(consumed) || consumed < 0) throw new Error('Invalid usage settlement.')
  // Atomic/idempotent, and pinned to the original UTC month even across midnight.
  return UsageBucketModel.findOneAndUpdate({ userId, period: reservation.period, 'reservations.id': reservation.id },
    { $pull: { reservations: { id: reservation.id } }, $inc: { used: consumed } }, { new: true }).lean()
}
