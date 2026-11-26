import { AUTH_COOKIE_NAME, signSessionToken } from '../../utils/jwt.js'
import { storeSession } from './authCache.js'
import { env } from '../../config/env.js'
import { recordAccountEvent } from './accountEvents.js'

export const WEB_SESSION_SECONDS = 8 * 60 * 60
export const REMEMBERED_SESSION_SECONDS = 30 * 24 * 60 * 60
export function deviceLabel(userAgent) {
  if (typeof userAgent !== 'string' || !userAgent.trim()) return null
  const browser = /Edg\//.test(userAgent) ? 'Edge' : /Firefox\//.test(userAgent) ? 'Firefox' : /Chrome\//.test(userAgent) ? 'Chrome' : /Safari\//.test(userAgent) ? 'Safari' : 'Other browser'
  const os = /Android/.test(userAgent) ? 'Android' : /iPhone|iPad/.test(userAgent) ? 'iOS' : /Windows/.test(userAgent) ? 'Windows' : /Macintosh/.test(userAgent) ? 'macOS' : /Linux/.test(userAgent) ? 'Linux' : 'Unknown OS'
  return `${browser} · ${os}`
}
export async function issueWebSession(res, req, user, { rememberMe = req.body?.rememberMe === true, expiresInSeconds, refreshed = false, authenticatedAt = new Date(), reauthenticatedAt } = {}) {
  const ttl = expiresInSeconds ?? (rememberMe ? REMEMBERED_SESSION_SECONDS : WEB_SESSION_SECONDS)
  const { token, jti } = signSessionToken(user.id, user.authVersion ?? 0, { expiresInSeconds: ttl })
  await storeSession(jti, { userId: user.id, rememberMe, kind: 'web', deviceLabel: deviceLabel(req.get?.('User-Agent')), authenticatedAt, reauthenticatedAt }, ttl)
  await recordAccountEvent(user.id, refreshed ? 'session_refreshed' : 'login', { kind: 'web' })
  res.cookie(AUTH_COOKIE_NAME, token, { httpOnly: true, sameSite: 'lax', secure: env.cookieSecure,
    ...(rememberMe ? { maxAge: ttl * 1000 } : {}) })
  return { jti }
}
