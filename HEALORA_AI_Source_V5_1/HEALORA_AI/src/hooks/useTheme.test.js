import { describe, expect, it } from 'vitest'
import { resolveAppliedTheme, resolveInitialTheme } from './useTheme.js'

function storage(values = {}) {
  const data = new Map(Object.entries(values))
  return {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: key => data.delete(key),
  }
}

describe('HEALORA theme preference', () => {
  it('defaults to Light even if the operating system is dark or legacy storage said System by default', () => {
    expect(resolveInitialTheme(storage())).toBe('light')
    expect(resolveInitialTheme(storage({ healora_theme: 'system' }))).toBe('light')
    expect(resolveInitialTheme(storage({ medai_theme: 'system' }))).toBe('light')
    expect(resolveAppliedTheme('light', true)).toBe('light')
  })

  it('preserves explicit Light and Dark choices independently of the operating system', () => {
    expect(resolveInitialTheme(storage({ healora_theme: 'light', healora_theme_explicit: '1' }))).toBe('light')
    expect(resolveAppliedTheme('light', true)).toBe('light')
    expect(resolveInitialTheme(storage({ healora_theme: 'dark', healora_theme_explicit: '1' }))).toBe('dark')
    expect(resolveAppliedTheme('dark', false)).toBe('dark')
    expect(resolveInitialTheme(storage({ medai_theme: 'dark' }))).toBe('dark')
  })

  it('follows the current operating-system preference only when System was explicitly selected', () => {
    expect(resolveInitialTheme(storage({ healora_theme: 'system', healora_theme_explicit: '1' }))).toBe('system')
    expect(resolveAppliedTheme('system', true)).toBe('dark')
    expect(resolveAppliedTheme('system', false)).toBe('light')
  })
})
