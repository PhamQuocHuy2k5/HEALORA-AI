import { describe, expect, it, vi, afterEach } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import SettingsModal from '../SettingsModal.jsx'
import ProfileTab from '../settings/ProfileTab.jsx'
import PersonalizationTab from '../settings/PersonalizationTab.jsx'
import UserAvatar from '../UserAvatar.jsx'
import { SETTINGS_SECTIONS, settingsSectionFromPath } from '../../data/settingsSections.js'
afterEach(() => vi.unstubAllGlobals())
describe('Settings contract rendering (server-side, not browser acceptance)', () => {
  it('offers exactly eleven valid, bilingual deep-link groups and rejects unknown paths', () => {
    expect(SETTINGS_SECTIONS).toHaveLength(11)
    expect(new Set(SETTINGS_SECTIONS.map(item => item.id)).size).toBe(11)
    for (const section of SETTINGS_SECTIONS) expect(settingsSectionFromPath('/settings/' + section.id)).toBe(section.id)
    expect(settingsSectionFromPath('/chat')).toBeNull()
    expect(settingsSectionFromPath('/settings/not-a-group')).toBeNull()
  })
  it('renders a labelled settings dialog with all navigation groups and an actual profile form', () => {
    vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) })
    const html = renderToStaticMarkup(<SettingsModal account={{ id: 'fixture', name: 'Fixture', username: 'fixture', email: 'fixture@example.invalid', role: 'user', planId: 'free' }} lang="en" theme="system" activeTab="account" />)
    expect(html).toContain('role="dialog"'); expect(html).toContain('aria-labelledby="settings-center-title"')
    expect(html.toLowerCase()).toContain('autocomplete="username"'); expect(html).toContain('Save profile')
    expect(html).not.toContain('type="file"')
  })
  it('does not present a profile avatar upload or unconfigured email as available', () => {
    const html = renderToStaticMarkup(<ProfileTab account={{ id: 'fixture', name: 'Fixture', username: 'fixture', planId: 'free' }} isEn />)
    expect(html.toLowerCase()).toContain('autocomplete="name"')
    expect(html).not.toContain('type="file"'); expect(html).not.toContain('data:image')
  })
  it('provides light, dark and system plus both product languages', () => {
    const html = renderToStaticMarkup(<PersonalizationTab theme="system" lang="vi" />)
    for (const value of ['light', 'dark', 'system', 'vi', 'en']) expect(html).toContain('value="' + value + '"')
  })
  it('renders user-chosen avatar style without loading an unselected external picture', () => {
    const html = renderToStaticMarkup(<UserAvatar account={{ name: 'Fixture User', avatarStyle: 'navy', picture: 'https://example.invalid/private.png' }} />)
    expect(html).not.toContain('<img'); expect(html).toContain('navy')
  })
})
