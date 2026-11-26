import { beforeEach, describe, expect, it, vi } from 'vitest'
import { verifyGoogleCredential } from './googleAuthService.js'
import { verifyFacebookCredential } from './facebookAuthService.js'

const { verifyIdToken } = vi.hoisted(() => ({ verifyIdToken: vi.fn() }))
vi.mock('google-auth-library', () => ({ OAuth2Client: class { verifyIdToken = verifyIdToken } }))
vi.mock('../config/env.js', () => ({ env: { googleClientId: 'fixture-client', facebookAppId: 'fixture-app',
  facebookAppSecret: 'fixture-secret-not-live', facebookGraphVersion: 'v25.0' } }))

const valid = () => ({ iss: 'https://accounts.google.com', aud: 'fixture-client', sub: 'google-fixture-sub',
  exp: Math.floor(Date.now() / 1000) + 300, email: 'fixture@gmail.com', email_verified: true, nonce: 'nonce-fixture' })
describe('Google token claim validation (mocked Google SDK verification)', () => {
  beforeEach(() => { verifyIdToken.mockReset() })
  it('requires SDK verification and returns provider sub as primary identity', async () => {
    verifyIdToken.mockResolvedValue({ getPayload: valid })
    expect(await verifyGoogleCredential('fixture-token', 'nonce-fixture')).toMatchObject({ subject: 'google-fixture-sub', emailVerified: true })
    expect(verifyIdToken).toHaveBeenCalledWith({ idToken: 'fixture-token', audience: 'fixture-client' })
  })
  it('rejects forged signatures rejected by the SDK without exposing provider errors', async () => {
    verifyIdToken.mockImplementation(async () => { throw new Error('private token details') })
    let rejected
    try { await verifyGoogleCredential('fake', 'nonce-fixture') } catch (error) { rejected = error }
    expect(rejected?.status).toBe(401)
    expect(rejected?.message).toBe('Không thể xác thực Google.')
  })
  it('requires independent contact verification for third-party email, but trusts verified Gmail/Workspace', async () => {
    verifyIdToken.mockResolvedValue({ getPayload: () => ({ ...valid(), email: 'fixture@example.invalid' }) })
    expect((await verifyGoogleCredential('fixture-token', 'nonce-fixture')).emailVerified).toBe(false)
    verifyIdToken.mockResolvedValue({ getPayload: () => ({ ...valid(), email: 'fixture@example.invalid', hd: 'example.invalid' }) })
    expect((await verifyGoogleCredential('fixture-token', 'nonce-fixture')).emailVerified).toBe(true)
  })
  it.each([{ iss: 'attacker' }, { aud: 'another-client' }, { exp: 1 }, { sub: '' }, { email_verified: false }, { nonce: 'wrong' }])('rejects invalid claims %j', async overrides => {
    verifyIdToken.mockResolvedValue({ getPayload: () => ({ ...valid(), ...overrides }) })
    await expect(verifyGoogleCredential('fixture-token', 'nonce-fixture')).rejects.toMatchObject({ status: 401 })
  })
})

const debug = () => ({ data: { is_valid: true, app_id: 'fixture-app', type: 'USER', user_id: '123456', expires_at: Date.now() / 1000 + 300 } })
const fetchFixture = data => vi.fn().mockResolvedValueOnce({ ok: true, json: async () => data })
  .mockResolvedValueOnce({ ok: true, json: async () => ({ id: '123456', name: 'Fixture user' }) })
describe('Facebook verification (mocked Graph API responses)', () => {
  it('validates App ID and subject and accepts a profile with no email', async () => {
    const fetchImpl = fetchFixture(debug())
    expect(await verifyFacebookCredential('fixture-token', { fetchImpl })).toMatchObject({ subject: '123456', email: undefined, emailVerified: false })
    expect(fetchImpl.mock.calls[1][0]).toContain('appsecret_proof=')
  })
  it.each([{ is_valid: false }, { app_id: 'attacker-app' }, { expires_at: 1 }, { type: 'APP' }, { user_id: '' }])('rejects fake/expired tokens %j', async override => {
    const data = debug(); Object.assign(data.data, override)
    await expect(verifyFacebookCredential('fixture-token', { fetchImpl: fetchFixture(data) })).rejects.toMatchObject({ status: 401 })
  })
})
