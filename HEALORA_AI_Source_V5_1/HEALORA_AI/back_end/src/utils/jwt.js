import jwt from 'jsonwebtoken'
import { randomUUID } from 'node:crypto'
import { env } from '../config/env.js'

const SESSION_EXPIRES_IN = '7d'
const MOBILE_ACCESS_EXPIRES_IN = '15m'
const MOBILE_REFRESH_EXPIRES_IN = '30d'
export const AUTH_COOKIE_NAME = 'medchat_token'

export function signSessionToken(userId, authVersion = 0, { expiresInSeconds } = {}) {
  const jti = randomUUID()
  const token = jwt.sign({ sub: userId, type: 'web_session', jti, av: authVersion }, env.jwtSecret, { expiresIn: expiresInSeconds ?? SESSION_EXPIRES_IN })
  return { token, jti }
}

export function signMobileAccessToken(userId, authVersion = 0) {
  return jwt.sign({ sub: userId, type: 'mobile_access', jti: randomUUID(), av: authVersion }, env.jwtSecret, { expiresIn: MOBILE_ACCESS_EXPIRES_IN })
}

export function signMobileRefreshToken(userId, authVersion = 0) {
  const tokenId = randomUUID()
  const token = jwt.sign({ sub: userId, type: 'mobile_refresh', jti: tokenId, av: authVersion }, env.jwtSecret, {
    expiresIn: MOBILE_REFRESH_EXPIRES_IN,
  })
  return {
    token,
    tokenId,
    expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
  }
}

export function verifySessionToken(token) {
  try {
    const payload = jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] })
    if (typeof payload.sub !== 'string' || !payload.sub) return null
    if (payload.type === 'mobile_refresh') return null
    // Normalize every accepted token type into { userId, jti? } so callers
    // (e.g. verifyTokenWithRevocationCheck) can read `.userId` uniformly.
    // Both token types participate in durable revocation and credential-version checks.
    if (payload.type === 'mobile_access') return typeof payload.jti === 'string' ? { userId: payload.sub, jti: payload.jti, authVersion: payload.av ?? 0 } : null
    // Web session token: include jti so callers can revoke the session.
    if (payload.type !== 'web_session' || typeof payload.jti !== 'string' || !payload.jti) return null
    return { userId: payload.sub, jti: payload.jti, authVersion: payload.av ?? 0 }
  } catch {
    return null
  }
}

export function verifyMobileRefreshToken(token) {
  try {
    const payload = jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] })
    if (payload.type !== 'mobile_refresh' || !payload.sub || !payload.jti) return null
    return { userId: payload.sub, tokenId: payload.jti, authVersion: payload.av ?? 0 }
  } catch {
    return null
  }
}
