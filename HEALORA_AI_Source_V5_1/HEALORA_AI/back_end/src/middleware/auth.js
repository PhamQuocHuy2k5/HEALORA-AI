import { AUTH_COOKIE_NAME, verifySessionToken } from '../utils/jwt.js'
import { UserModel } from '../db/user.model.js'
import { isSessionRevoked } from '../services/auth/authCache.js'
import { asyncHandler } from '../utils/asyncHandler.js'
import mongoose from 'mongoose'
import { accountEnabled } from '../services/auth/accountState.js'

export function extractToken(req) {
  if (req.cookies?.[AUTH_COOKIE_NAME]) return req.cookies[AUTH_COOKIE_NAME]
  const authHeader = req.headers.authorization
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.substring(7)
  }
  if (req.headers['x-session-token']) return req.headers['x-session-token']
  return null
}

async function verifyTokenWithRevocationCheck(token) {
  const payload = verifySessionToken(token)
  if (!payload) return null

  // `verifySessionToken` normalizes every accepted token type into an object
  // ({ userId, jti? }). Defensive string-coercion is kept here in case the
  // jwt helper is ever refactored to return a raw subject again.
  const userId = typeof payload === 'string' ? payload : payload.userId
  if (!userId) return null

  // Both web and mobile access tokens carry a durable, revocable session ID.
  if (payload.jti && (await isSessionRevoked(payload.jti))) {
    return null
  }
  if (mongoose.connection.readyState === 1) {
    const user = await UserModel.findOne({ id: userId }).lean()
    if (!accountEnabled(user) || (user.authVersion ?? 0) !== (payload.authVersion ?? 0)) return null
  }

  return { userId, jti: payload.jti }
}

export const requireAuth = asyncHandler(async (req, res, next) => {
  const token = extractToken(req)
  const identity = token ? await verifyTokenWithRevocationCheck(token) : null
  if (!identity) {
    res.status(401).json({ error: 'Bạn cần đăng nhập để thực hiện thao tác này.' })
    return
  }
  req.userId = identity.userId
  req.sessionId = identity.jti
  next()
})

// For routes usable by both guests and logged-in users (e.g. chat), where
// we still want to attribute usage to an account when one is present.
export const attachUserIfPresent = asyncHandler(async (req, _res, next) => {
  const token = extractToken(req)
  const identity = token ? await verifyTokenWithRevocationCheck(token) : null
  req.userId = identity?.userId || null
  req.sessionId = identity?.jti
  next()
})

export const requireAdmin = asyncHandler(async (req, res, next) => {
  if (!req.userId) {
    res.status(401).json({ error: 'Bạn cần đăng nhập để thực hiện thao tác này.' })
    return
  }
  // Admin is granted exclusively by the DB role (promote via
  // `node scripts/promote-admin.js <email>`). Never by matching a configured
  // email address — that would let whoever registers that address first
  // escalate to admin.
  const user = await UserModel.findOne({ id: req.userId }).lean()
  const isAdmin = user?.role === 'admin'
  if (!isAdmin) {
    res.status(403).json({ error: 'Bạn không có quyền truy cập chức năng này.' })
    return
  }
  next()
})
