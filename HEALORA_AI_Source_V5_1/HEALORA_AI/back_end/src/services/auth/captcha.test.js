import { beforeEach, describe, expect, it, vi } from 'vitest'
import { verifyCaptcha } from './captcha.js'
import { AuthChallengeModel } from '../../db/auth_challenge.model.js'

// Official Cloudflare test keys; Siteverify responses below are MOCKED.
vi.mock('../../config/env.js', () => ({ env: {
  turnstileSiteKey: '1x00000000000000000000AA', turnstileSecret: '1x0000000000000000000000000000000AA',
  turnstileHostnames: ['localhost'],
} }))
vi.mock('../../db/auth_challenge.model.js', () => ({ AuthChallengeModel: { create: vi.fn() }, AuthRiskModel: {} }))
const now = Date.now()
const valid = () => ({ success: true, hostname: 'localhost', action: 'signup', challenge_ts: new Date(now).toISOString() })
const response = data => async () => ({ ok: true, json: async () => data })
describe('Turnstile verification with mocked provider responses', () => {
  beforeEach(() => { vi.clearAllMocks(); AuthChallengeModel.create.mockResolvedValue({}) })
  it('accepts valid metadata and sends the configured secret to Siteverify only', async () => {
    const fetchImpl = vi.fn(response(valid()))
    await verifyCaptcha('XXXX.DUMMY.TOKEN.XXXX', 'signup', { fetchImpl, now })
    expect(fetchImpl.mock.calls[0][0]).toBe('https://challenges.cloudflare.com/turnstile/v0/siteverify')
    expect(AuthChallengeModel.create).toHaveBeenCalledWith(expect.objectContaining({ kind: 'captcha', digest: expect.any(String) }))
  })
  it.each([
    ['fake', { success: false, 'error-codes': ['invalid-input-response'] }],
    ['expired', { ...valid(), challenge_ts: new Date(now - 301000).toISOString() }],
    ['wrong hostname', { ...valid(), hostname: 'attacker.example' }],
    ['wrong action', { ...valid(), action: 'signin' }],
    ['provider duplicate', { success: false, 'error-codes': ['timeout-or-duplicate'] }],
  ])('rejects %s', async (_name, data) => {
    await expect(verifyCaptcha('XXXX.DUMMY.TOKEN.XXXX', 'signup', { fetchImpl: response(data), now })).rejects.toMatchObject({ status: 400 })
    expect(AuthChallengeModel.create).not.toHaveBeenCalled()
  })
  it('rejects token reuse even if Siteverify returns success twice', async () => {
    AuthChallengeModel.create.mockRejectedValue({ code: 11000 })
    await expect(verifyCaptcha('XXXX.DUMMY.TOKEN.XXXX', 'signup', { fetchImpl: response(valid()), now })).rejects.toMatchObject({ status: 400 })
  })
  it('fails closed on verification service failures', async () => {
    await expect(verifyCaptcha('token', 'signup', { fetchImpl: async () => { throw new Error('secret internal URL') } })).rejects.toMatchObject({ status: 503, publicCode: 'CAPTCHA_UNAVAILABLE' })
  })
  it('blocks official dummy keys outside test mode', async () => {
    const previous = process.env.NODE_ENV; process.env.NODE_ENV = 'production'
    try { await expect(verifyCaptcha('token', 'signup')).rejects.toMatchObject({ status: 503 }) }
    finally { process.env.NODE_ENV = previous }
  })
})
