import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import LegalPage from '../LegalPage.jsx'
import PaymentTab from '../settings/PaymentTab.jsx'
import ChatInput from '../ChatInput.jsx'
import { EvaluationPanel, KnowledgePanel } from '../admin/KnowledgePanel.jsx'
import { getPlan } from '../../data/account.js'

afterEach(() => vi.unstubAllGlobals())
describe('transparent healthcare product states', () => {
  it('reports an unconfigured checkout rather than an endless loading or payment simulation', () => {
    const html = renderToStaticMarkup(<PaymentTab account={{ planId: 'free' }} isEn gatewayStatus="unavailable" />)
    expect(html).toContain('PayPal is unavailable')
    expect(html).not.toContain('Loading secure PayPal')
    expect(html).not.toContain('ZIP')
    expect(html).not.toContain('Specialist')
  })
  it('does not promise unimplemented response priority or new medical specialties for Pro', () => {
    const features = getPlan('pro', 'en').features.join(' ')
    expect(features).not.toMatch(/priority|specialties|unlimited/i)
    expect(features).toContain('verified payment')
  })
  it.each(['vi', 'en'])('privacy %s describes actual administrative access and localhost HTTP limits', lang => {
    vi.stubGlobal('localStorage', { getItem: () => lang })
    const html = renderToStaticMarkup(<LegalPage type="privacy" />)
    expect(html).toContain('/assets/brand/v64/healora-logo-horizontal.png')
    expect(html).not.toMatch(/256-bit|PCI-DSS/)
    expect(html).toContain(lang === 'en' ? 'Authorized administrators' : 'Quản trị viên được phân quyền')
    expect(html).toContain(lang === 'en' ? 'HTTP connections do not use TLS' : 'HTTP không có mã hóa TLS')
  })
  it('does not display inactive attachment or voice controls as available features', () => {
    const html = renderToStaticMarkup(<ChatInput value="" specialtyId="health_consultation" lang="en" />)
    expect(html).toContain('Your health question')
    expect(html).not.toMatch(/coming soon|Attach file|Voice input/)
  })
  it('labels observed evaluation as operational data without fabricated clinical accuracy', () => {
    const html = renderToStaticMarkup(<EvaluationPanel evaluation={{ windowDays: 30, requests: 0, withSources: 0,
      withoutSources: 0, abstentions: 0, generationUnknown: 0, ratings: { helpful: 0, notHelpful: 0 }, models: [], averageDurationMs: null,
      generatedAt: '2026-11-20T00:00:00Z' }} />)
    expect(html).toContain('Chưa có nhật ký RAG')
    expect(html).toContain('Chưa được kiểm định lâm sàng')
    expect(html).not.toContain('%')
  })
  it('keeps the knowledge catalog read-only and links the supplied canonical source', () => {
    const html = renderToStaticMarkup(<KnowledgePanel catalog={{ configuredProvider: 'local', documents: [{ id: 'unit-fixture', title: 'Reference fixture',
      url: 'https://www.nhs.uk/symptoms/headaches/', scope: 'General information', sourceVersion: 'Unit fixture version', license: 'OGL-UK-3.0',
      licenseUrl: 'https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/', termsUrl: 'https://www.nhs.uk/our-policies/terms-and-conditions/',
      rightsReviewedAt: '2026-11-20', retrievedAt: '2026-11-20T00:00:00Z', reviewBy: '2026-11-24T00:00:00Z' }] }} />)
    expect(html).toContain('Danh mục chỉ đọc')
    expect(html).toContain('href="https://www.nhs.uk/symptoms/headaches/"')
    expect(html).not.toContain('type="file"')
  })
})
