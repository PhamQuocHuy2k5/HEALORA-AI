import { randomUUID } from 'node:crypto'
import { UserModel } from './user.model.js'
import { normalizeEmail, normalizeUsername } from '../utils/accountValidation.js'
import { reserveMonthlyUsage } from '../services/usage.js'

export async function findUserByEmail(email) {
  return await UserModel.findOne({ email: normalizeEmail(email) }).lean()
}

export async function findUserByUsername(username) {
  return UserModel.findOne({ usernameKey: normalizeUsername(username).usernameKey }).lean()
}

export async function findUserById(id) {
  return await UserModel.findOne({ id }).lean()
}

export async function createUser({ name, email, username, passwordHash, provider, planId, picture, emailVerified, googleSub, facebookId, consent }) {
  const user = new UserModel({
    id: randomUUID(),
    name,
    ...(username === undefined ? {} : normalizeUsername(username)),
    ...(email ? { email: normalizeEmail(email) } : {}),
    emailVerified,
    ...(googleSub ? { googleSub } : {}),
    ...(facebookId ? { facebookId } : {}),
    role: 'user',
    passwordHash: passwordHash ?? null,
    provider,
    planId,
    picture: picture ?? null,
    ...(consent ? { consent } : {}),
    tokensUsed: 0,
  })
  await user.save()
  return user.toObject()
}

export async function updateUser(id, patch) {
  if ('username' in patch || 'usernameKey' in patch) {
    const { usernameKey: _ignored, ...rest } = patch
    patch = { ...rest, ...normalizeUsername(patch.username) }
  }
  return await UserModel.findOneAndUpdate(
    { id },
    { $set: patch },
    { new: true, runValidators: true }
  ).lean()
}

export async function incrementUsage(id, tokens) {
  return await UserModel.findOneAndUpdate(
    { id },
    { $inc: { tokensUsed: tokens } },
    { new: true }
  ).lean()
}

// Reserves usage before an LLM request. The conditional update makes the
// quota check atomic across concurrent requests from the same account.
export async function reserveUsage(id, tokenLimit, tokens) {
  return reserveMonthlyUsage(id, tokenLimit, tokens)
}

export function toPublicUser(user) {
  if (!user) return null
  const fields = ['id', 'name', 'username', 'email', 'provider', 'picture', 'planId',
    'tokensUsed', 'role', 'status', 'avatarStyle', 'preferences', 'usernameChangedAt', 'subscriptionExpiresAt', 'subscriptionStatus', 'autoRenew', 'createdAt', 'planSource']
  return { ...Object.fromEntries(fields.filter(key => user[key] !== undefined).map(key => [key, user[key]])),
    hasPassword: Boolean(user.passwordHash), emailVerified: user.emailVerified === true,
    linkedProviders: ['google', 'facebook'].filter(provider => Boolean(user[provider === 'google' ? 'googleSub' : 'facebookId'])),
  }
}
