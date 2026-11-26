import { randomUUID } from 'node:crypto'
import { UserModel } from '../../db/user.model.js'
import { normalizeEmail, normalizeUsername } from '../../utils/accountValidation.js'
import { hashPassword } from '../../utils/passwordHash.js'
import { DEFAULT_PLAN_ID } from '../../config/plans.js'
import { HttpError } from '../../utils/httpError.js'

// Only called by the local CLI and integration harness, never an HTTP route.
export async function createDevelopmentAccount({ username, email, password, role }) {
  if (process.env.NODE_ENV === 'production') throw new Error('Development account seeding is disabled in production.')
  if (!['user', 'admin'].includes(role)) throw new HttpError(400, 'Invalid role.')
  if (typeof password !== 'string' || password.length < 12) throw new HttpError(400, 'Use a password of at least 12 characters.')
  const normalized = normalizeUsername(username)
  const normalizedEmail = normalizeEmail(email)
  await UserModel.init()
  // The unique DB indexes also prevent concurrent duplicate creation. Never
  // upsert: an existing account must not be silently promoted or overwritten.
  const existing = await UserModel.exists({ $or: [{ usernameKey: normalized.usernameKey }, { email: normalizedEmail }] })
  if (existing) throw new HttpError(409, 'Username or email already exists; no account was changed.')
  return UserModel.create({
    id: randomUUID(), ...normalized, email: normalizedEmail, name: normalized.username,
    role, provider: 'form', passwordHash: await hashPassword(password), planId: DEFAULT_PLAN_ID,
  })
}
