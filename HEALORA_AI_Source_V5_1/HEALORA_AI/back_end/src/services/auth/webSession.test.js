import { describe, it, expect, vi } from 'vitest'
import jwt from 'jsonwebtoken'
import { issueWebSession, deviceLabel, WEB_SESSION_SECONDS, REMEMBERED_SESSION_SECONDS } from './webSession.js'
import { passwordLoginAllowed, accountEnabled } from './accountState.js'
vi.mock('./authCache.js', () => ({ storeSession: vi.fn(async () => {}) }))
vi.mock('./accountEvents.js', () => ({ recordAccountEvent: vi.fn(async () => {}) }))
describe('web session lifecycle policy', () => {
  it.each([false, true])('rememberMe=%s controls token expiry and persistent cookie', async rememberMe => {
    const cookie = vi.fn(), req = { body: { rememberMe }, get: () => 'Mozilla/5.0 Windows Chrome/142.0' }
    await issueWebSession({ cookie }, req, { id: 'fixture-user', authVersion: 3 })
    const [, token, options] = cookie.mock.calls[0]
    const claims = jwt.decode(token), ttl = rememberMe ? REMEMBERED_SESSION_SECONDS : WEB_SESSION_SECONDS
    expect(claims.exp - claims.iat).toBe(ttl)
    expect(claims.av).toBe(3)
    expect(options.httpOnly).toBe(true)
    expect(options.sameSite).toBe('lax')
    if (rememberMe) expect(options.maxAge).toBe(ttl * 1000)
    else expect(options).not.toHaveProperty('maxAge')
  })
  it('does not invent device details when the caller supplies no user agent', () => {
    expect(deviceLabel()).toBeNull()
    expect(deviceLabel('Mozilla Windows Chrome/142 Edg/142')).toBe('Edge · Windows')
  })
  it.each(['locked', 'disabled', 'deleted'])('refuses explicit account status %s', status => {
    expect(accountEnabled({ status })).toBe(false)
    expect(passwordLoginAllowed({ provider: 'form', emailVerified: true, status })).toBe(false)
  })
  it('rejects explicitly unverified form accounts while keeping legacy email-only accounts compatible', () => {
    expect(passwordLoginAllowed({ provider: 'form', emailVerified: false })).toBe(false)
    expect(passwordLoginAllowed({ provider: 'form' })).toBe(true)
  })
})
