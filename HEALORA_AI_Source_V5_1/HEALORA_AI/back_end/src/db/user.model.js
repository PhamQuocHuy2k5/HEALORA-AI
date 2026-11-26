import mongoose from 'mongoose'
import { normalizeUsername, USERNAME_RE } from '../utils/accountValidation.js'

const userSchema = new mongoose.Schema({
  planSource: { type: String, enum: ['none', 'sandbox_admin', 'verified_payment'], default: 'none' },
  id: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  username: { type: String, trim: true, match: USERNAME_RE },
  usernameKey: { type: String, lowercase: true, trim: true },
  email: { type: String, lowercase: true, trim: true },
  emailVerified: { type: Boolean },
  googleSub: { type: String },
  facebookId: { type: String },
  authVersion: { type: Number, default: 0 },
  status: { type: String, enum: ['active', 'locked', 'disabled', 'deleted'], default: 'active' },
  passwordHash: { type: String, default: null },
  provider: { type: String, required: true },
  picture: { type: String, default: null },
  avatarStyle: { type: String, enum: ['provider', 'blue', 'teal', 'navy'], default: 'provider' },
  usernameChangedAt: { type: Date },
  preferences: {
    theme: { type: String, enum: ['light', 'dark', 'system'], default: 'light' },
    themePreferenceSet: { type: Boolean, default: false },
    language: { type: String, enum: ['vi', 'en'], default: 'vi' },
    fontSize: { type: String, enum: ['standard', 'large'], default: 'standard' },
    securityNotifications: { type: Boolean, default: true },
    feedbackNotifications: { type: Boolean, default: true },
    billingNotifications: { type: Boolean, default: true },
  },
  consent: { termsAt: Date, privacyAt: Date, version: String },
  planId: { type: String, required: true },
  tokensUsed: { type: Number, default: 0 },
  role: { type: String, enum: ['user', 'admin'], default: 'user' },
  subscriptionExpiresAt: { type: Date, default: null },
  subscriptionStatus: { type: String, enum: ['active', 'past_due', 'canceled', 'none'], default: 'none' },
  autoRenew: { type: Boolean, default: false },
  billingMethod: { type: String, enum: ['stripe', 'momo', null], default: null },
  billingToken: { type: String, default: null },
  billingDetails: { type: mongoose.Schema.Types.Mixed, default: null },
  createdAt: { type: Date, default: Date.now },
}, {
  versionKey: false,
})

// Existing email-only accounts do not have a username. A partial unique index
// preserves them while preventing case-insensitive username collisions.
userSchema.index({ usernameKey: 1 }, { unique: true, partialFilterExpression: { usernameKey: { $type: 'string' } } })
userSchema.index({ email: 1 }, { name: 'email_normalized_unique', unique: true, partialFilterExpression: { email: { $type: 'string' } } })
for (const field of ['googleSub', 'facebookId']) {
  userSchema.index({ [field]: 1 }, { unique: true, partialFilterExpression: { [field]: { $type: 'string' } } })
}
userSchema.pre('validate', function () {
  if (this.username !== undefined && this.username !== null) {
    const normalized = normalizeUsername(this.username)
    this.username = normalized.username
    this.usernameKey = normalized.usernameKey
  } else if (this.usernameKey !== undefined) {
    this.invalidate('usernameKey', 'Username key requires a valid username.')
  }
})

// Mongoose model mapping to the 'users' collection
export const UserModel = mongoose.model('User', userSchema, 'users')

export async function ensureUserIndexes() {
  await UserModel.init()
  // Replace only the legacy email index after the new partial unique index is
  // present. This permits Facebook identities without inventing an email and
  // preserves every account document and uniqueness for actual email values.
  const indexes = await UserModel.collection.indexes()
  if (indexes.some(i => i.name === 'email_normalized_unique' && i.unique)) {
    for (const index of indexes) {
      if (index.name !== 'email_normalized_unique' && index.unique && !index.partialFilterExpression &&
          Object.keys(index.key).length === 1 && index.key.email === 1) await UserModel.collection.dropIndex(index.name)
    }
  }
}
