import { describe, expect, it, vi } from 'vitest'
import { EventEmitter } from 'node:events'
import { randomBytes } from 'node:crypto'
import { readPassword } from '../../../scripts/seed-dev-accounts.js'
import { createDevelopmentAccount } from './devAccounts.js'

function terminal() {
  const input = new EventEmitter()
  Object.assign(input, { isTTY: true, setRawMode: vi.fn(), resume: vi.fn(), pause: vi.fn() })
  return { input, output: { isTTY: true, write: vi.fn() }, prepareInput: vi.fn() }
}

describe('private seed password entry', () => {
  it('collects input without echoing the password or its length', async () => {
    const term = terminal()
    const password = randomBytes(18).toString('base64url')
    const promise = readPassword('Password: ', term)
    for (const char of password) term.input.emit('keypress', char, { name: char })
    term.input.emit('keypress', '\r', { name: 'return' })
    expect(await promise).toBe(password)
    expect(term.output.write.mock.calls).toEqual([['Password: '], ['\n']])
    expect(term.input.setRawMode.mock.calls).toEqual([[true], [false]])
    expect(term.input.listenerCount('keypress')).toBe(0)
  })
  it('restores the terminal after cancellation', async () => {
    const term = terminal()
    const promise = readPassword('Password: ', term)
    term.input.emit('keypress', '\u0003', { name: 'c', ctrl: true })
    await expect(promise).rejects.toThrow('Cancelled')
    expect(term.input.setRawMode).toHaveBeenLastCalledWith(false)
    expect(term.input.pause).toHaveBeenCalled()
  })
  it('rejects non-interactive and piped input', () => {
    const term = terminal(); term.input.isTTY = false
    expect(() => readPassword('Password: ', term)).toThrow('private interactive terminal')
  })
  it('blocks seeding in production before touching MongoDB', async () => {
    const previous = process.env.NODE_ENV
    process.env.NODE_ENV = 'production'
    try { await expect(createDevelopmentAccount({})).rejects.toThrow('disabled in production') }
    finally { process.env.NODE_ENV = previous }
  })
})
