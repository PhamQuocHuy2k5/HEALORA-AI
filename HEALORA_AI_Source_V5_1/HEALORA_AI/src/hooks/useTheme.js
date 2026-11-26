import { useCallback, useEffect, useState } from 'react'

const valid = value => ['light', 'dark', 'system'].includes(value) ? value : null
const THEME_KEY = 'healora_theme'
const EXPLICIT_KEY = 'healora_theme_explicit'

export function resolveInitialTheme(storage = globalThis.localStorage) {
  try {
    const current = valid(storage?.getItem(THEME_KEY))
    const explicitlySelected = storage?.getItem(EXPLICIT_KEY) === '1'
    if (current) return current === 'system' && !explicitlySelected ? 'light' : current

    // The previous hook persisted `system` as its default. Preserve only a
    // concrete legacy choice; an old default must not inherit Windows dark mode.
    const legacy = valid(storage?.getItem('medai_theme') ?? storage?.getItem('chat-med-theme'))
    if (legacy === 'light' || legacy === 'dark') {
      storage?.setItem(THEME_KEY, legacy)
      storage?.setItem(EXPLICIT_KEY, '1')
      return legacy
    }
  } catch { /* Device storage may be disabled. */ }
  return 'light'
}

export function resolveAppliedTheme(mode, systemIsDark) {
  return mode === 'system' ? (systemIsDark ? 'dark' : 'light') : mode
}

export function useTheme() {
  const [theme, updateTheme] = useState(resolveInitialTheme)
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      document.documentElement.dataset.theme = resolveAppliedTheme(theme, media.matches)
      document.documentElement.dataset.themeMode = theme
    }
    apply(); media.addEventListener('change', apply)
    try { localStorage.setItem(THEME_KEY, theme); localStorage.removeItem('medai_theme'); localStorage.removeItem('chat-med-theme') } catch { /* Applied preference remains active for this page. */ }
    return () => media.removeEventListener('change', apply)
  }, [theme])
  const setTheme = useCallback(value => {
    const next = valid(value)
    if (!next) return
    try { localStorage.setItem(EXPLICIT_KEY, '1') } catch { /* State still applies for this page. */ }
    updateTheme(next)
  }, [])
  const toggleTheme = useCallback(() => {
    const systemIsDark = window.matchMedia('(prefers-color-scheme: dark)').matches
    setTheme((theme === 'system' ? systemIsDark : theme === 'dark') ? 'light' : 'dark')
  }, [setTheme, theme])
  return { theme, setTheme, toggleTheme }
}