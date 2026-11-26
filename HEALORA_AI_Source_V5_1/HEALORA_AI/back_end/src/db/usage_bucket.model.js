import mongoose from 'mongoose'
const schema = new mongoose.Schema({
  userId: { type: String, required: true },
  period: { type: String, required: true },
  used: { type: Number, default: 0, min: 0 },
  baseline: { type: Number, default: 0, min: 0 },
  reservations: [{ _id: false, id: String, tokens: Number, expiresAt: Date }],
}, { versionKey: false, timestamps: true, collection: 'usage_buckets' })
schema.index({ userId: 1, period: 1 }, { unique: true })
export const UsageBucketModel = mongoose.model('UsageBucket', schema)
