import { describe, expect, it } from 'vitest'
import { randomBytes } from 'node:crypto'
import jwt from 'jsonwebtoken'
import { normalizeUsername, normalizeEmail } from './accountValidation.js'
import { UserModel } from '../db/user.model.js'
import { toPublicUser } from '../db/usersRepo.js'
import { toPublicPayment } from './publicPayment.js'
import { hashPassword, verifyPassword } from './passwordHash.js'
import { verifySessionToken } from './jwt.js'
import { env } from '../config/env.js'
import { MEDICAL_DISCLAIMERS, sanitizeMedicalOutput } from './medicalSafety.js'

describe('account security contracts', () => {
  it('normalizes usernames consistently and leaves old email-only accounts valid', async () => {
    expect(normalizeUsername(' DA2HP ')).toEqual({ username: 'DA2HP', usernameKey: 'da2hp' })
    expect(normalizeEmail(' User@Example.com ')).toBe('user@example.com')
    const old = new UserModel({ id: 'old', name: 'Legacy', email: 'old@example.com', provider: 'form', planId: 'free' })
    await expect(old.validate()).resolves.toBeUndefined()
    const named = new UserModel({ id: 'new', name: 'New', email: 'new@example.com', username: ' ND1 ', usernameKey: 'spoofed', provider: 'form', planId: 'free' })
    await named.validate()
    expect(named.usernameKey).toBe('nd1')
  })
  it.each([null, {}, { $ne: null }, '', 'ab', 'a'.repeat(33), 'a b', 'ad@min', 'admin\nother', 'ĐăngNhập'])('rejects invalid username %j', value => {
    expect(() => normalizeUsername(value)).toThrow()
  })
  it('does not expose password hashes, billing tokens, billing details or unknown future secrets', () => {
    const user = toPublicUser({ id: 'u1', username: 'ND1', role: 'user', passwordHash: 'secret',
      billingToken: 'token', billingDetails: { card: 'secret' }, billingMethod: 'stripe', futureSecret: 'sensitive' })
    expect(user).toEqual({ id: 'u1', username: 'ND1', role: 'user', hasPassword: true, emailVerified: false, linkedProviders: [] })
    expect(toPublicPayment({ id: 'p1', amount: 1, billingToken: 'token', paypalCaptureId: 'capture', internal: 'secret' }))
      .toEqual({ id: 'p1', amount: 1 })
  })
  it('hashes passwords and rejects bcrypt truncation including multibyte input', async () => {
    const password = randomBytes(18).toString('base64url')
    const hash = await hashPassword(password)
    expect(hash).not.toBe(password)
    expect(await verifyPassword(password, hash)).toBe(true)
    expect(await verifyPassword(password + 'wrong', hash)).toBe(false)
    await expect(hashPassword('á'.repeat(37))).rejects.toThrow()
    expect(await verifyPassword('a'.repeat(73), hash)).toBe(false)
    expect(await verifyPassword({ $ne: null }, hash)).toBe(false)
  })
  it('rejects signed tokens of unknown type, tokens without a subject and tokens without session ID', () => {
    for (const payload of [{ sub: 'u', type: 'other' }, { type: 'web_session', jti: 'j' }, { sub: 'u', type: 'web_session' }]) {
      expect(verifySessionToken(jwt.sign(payload, env.jwtSecret))).toBeNull()
    }
  })
})

describe('medical output boundary', () => {
  it('filters percentages before output and always appends a product disclaimer', () => {
    const output = sanitizeMedicalOutput('Bệnh X: 92%\nRisk: 15.5 percent\n30 phần trăm', 'vi')
    expect(output).not.toMatch(/92|15\.5|30/)
    expect(output).toContain(MEDICAL_DISCLAIMERS.vi)
    expect(sanitizeMedicalOutput(output, 'vi')).toBe(output)
    expect(sanitizeMedicalOutput('hello', 'toString')).toContain(MEDICAL_DISCLAIMERS.vi)
  })
  it('keeps backend safety notices exactly aligned with the UI', async () => {
    const ui = await import('../../../src/constants/medicalDisclaimer.js')
    expect(MEDICAL_DISCLAIMERS).toEqual(ui.MEDICAL_DISCLAIMERS)
  })
})
