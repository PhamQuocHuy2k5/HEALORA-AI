import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { verificationEmail } from './emailTemplates.js'

describe('approved verification email template', () => {
  it.each(['signup', 'password_reset'])('brands %s with the exact approved raster attachment and a plain-text alternative', purpose => {
    const email = verificationEmail({ code: '012345', purpose })
    expect(email.html).toContain('cid:healora-approved-brand')
    expect(email.html).toContain('Health Meets Artificial Intelligence.')
    expect(email.text).toContain('Mã xác minh HEALORA AI: 012345')
    expect(email.attachments[0].content.equals(readFileSync(new URL('../../../public/assets/brand/v64/healora-logo-horizontal.png', import.meta.url)))).toBe(true)
    expect(email.html).not.toContain('<svg')
    expect(email.html).not.toContain('https://')
  })
  it('refuses markup or malformed values in OTP fields', () => {
    expect(() => verificationEmail({ code: '<script>', purpose: 'signup' })).toThrow()
    expect(() => verificationEmail({ code: '123456', purpose: 'admin' })).toThrow()
  })
})
