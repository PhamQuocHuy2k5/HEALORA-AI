import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import LandingPage from '../LandingPage.jsx'
import Sidebar from '../Sidebar.jsx'
import DashboardView from '../DashboardView.jsx'
import { PulseIcon } from '../Icons.jsx'
import BrandLogo from '../BrandLogo.jsx'
import { BRAND } from '../../constants/brand.js'
import { getMedicalDisclaimer } from '../../constants/medicalDisclaimer.js'

describe('HEALORA V6.4 approved identity and access boundaries', () => {
  it.each(['vi', 'en'])('landing %s explains reference coverage and medical limits', lang => {
    const html = renderToStaticMarkup(<LandingPage lang={lang} />)
    expect(html).toContain('HEALORA')
    expect(html).toContain(getMedicalDisclaimer(lang))
    expect(html).not.toMatch(/MedAI|MedChat247|99.9%|10,000/)
    expect(html).toContain(lang === 'en' ? 'fever in adults' : 'sốt ở người lớn')
    expect(html).not.toContain('>Admin<')
  })
  it('reuses the approved raster logo without rebuilding an old SVG monogram', () => {
    const html = renderToStaticMarkup(<><PulseIcon /><PulseIcon /></>)
    expect([...html.matchAll(/src="\/assets\/brand\/v64\/healora-icon-192.png"/g)]).toHaveLength(2)
    expect(html).not.toMatch(/linearGradient|data:image|<svg/)
  })
  it('preserves the approved horizontal aspect ratio and official slogan', () => {
    const html = renderToStaticMarkup(<BrandLogo />)
    expect(html).toContain(BRAND.slogan)
    expect(html).toContain('width="1973" height="587"')
    expect(html).toContain(BRAND.horizontal)
    expect(html).not.toContain('<svg')
  })
  it('labels the hero workflow as an illustration and retains functional section links', () => {
    const html = renderToStaticMarkup(<LandingPage />)
    expect(html).toContain('MINH HỌA LUỒNG TRÒ CHUYỆN')
    for (const section of ['features', 'approach', 'sources', 'faq']) expect(html).toContain(`id="${section}"`)
    expect(html).toContain('<details>')
    expect(html).not.toContain('landing-monogram')
  })
  it('renders history selection, rename and deletion as separate accessible controls', () => {
    const html = renderToStaticMarkup(<Sidebar lang="en" account={null} conversations={[{ id: 'a', title: 'Headache information' }]} activeId="a" searchTerm="" />)
    expect(html).toContain('aria-current="page"')
    expect(html).toContain('aria-label="Recent conversations"')
    expect(html).toContain('aria-label="Rename')
    expect(html).toContain('aria-label="Delete')
    expect(html).not.toMatch(/<button[^>]*>(?:(?!<\/button>)[\s\S])*<button/)
  })
  it('refuses to render management content for an ordinary user', () => {
    const html = renderToStaticMarkup(<DashboardView account={{ name: 'Member', role: 'user' }} />)
    expect(html).toContain('role="alert"')
    expect(html).not.toContain('admin-side')
  })
})
