import { describe, expect, it } from 'vitest'
import { groundedProposals, parseProposalOutput } from './memoryExtractor.js'
import { rankMemoriesForPrompt } from './memoryRanking.js'
import { encryptText, decryptText, memoryFingerprint } from '../../utils/memoryCrypto.js'
describe('sensitive memory grounding and encryption', () => {
  const proposal = quote => [{ quote, category: 'allergy', subject: 'self' }]
  const settings = { autoRememberAllergies: true }
  it('parses escaped structural quotes from local model output without relaxing quote grounding', () => {
    const parsed = parseProposalOutput('[{category:\\"allergy\\", quote:\\"I have a latex allergy.\\", subject:\\"self\\"}]')
    expect(parsed).toEqual([{ category: 'allergy', quote: 'I have a latex allergy.', subject: 'self' }])
    expect(groundedProposals(parsed, [{ role: 'user', content: 'I have a latex allergy.' }], settings)).toHaveLength(1)
    expect(parseProposalOutput('[{category: allergy, quote: missing JSON}]')).toEqual([])
  })
  it('accepts exact first-person user quotes, never generated assistant content', () => {
    const quote = 'I have a penicillin allergy'
    expect(groundedProposals(proposal(quote), [{ role: 'user', content: quote }], settings)).toHaveLength(1)
    expect(groundedProposals(proposal(quote), [{ role: 'assistant', content: quote }], settings)).toEqual([])
    expect(groundedProposals(proposal(quote), [{ role: 'user', content: 'Please explain allergies' }], settings)).toEqual([])
  })
  it.each(['I do not have an allergy', 'I might have an allergy', 'My mother has an allergy', 'If I have an allergy'])('rejects ambiguous/third-party/negated quote: %s', quote => {
    expect(groundedProposals(proposal(quote), [{ role: 'user', content: quote }], settings)).toEqual([])
  })
  it('honors scope choices and never dumps unrelated personal history into a prompt', () => {
    const quote = 'I have a penicillin allergy'
    expect(groundedProposals(proposal(quote), [{ role: 'user', content: quote }], {})).toEqual([])
    expect(rankMemoriesForPrompt([{ content: quote, category: 'allergy', createdAt: new Date() }], 'sleep routine')).toEqual([])
    expect(rankMemoriesForPrompt([{ content: quote, category: 'allergy', createdAt: new Date() }], 'penicillin')).toHaveLength(1)
  })
  it('encrypts with distinct IVs; tampering fails authentication and fingerprints are owner-bound', () => {
    const first = encryptText('Isolated test health report'), second = encryptText('Isolated test health report')
    expect(first).not.toBe(second); expect(decryptText(first)).toBe('Isolated test health report')
    const pieces = first.split(':'); pieces[2] = (pieces[2][0] === 'a' ? 'b' : 'a') + pieces[2].slice(1)
    expect(decryptText(pieces.join(':'))).toBeNull()
    expect(memoryFingerprint('A', 'allergy', 'reported')).not.toBe(memoryFingerprint('B', 'allergy', 'reported'))
  })
})
