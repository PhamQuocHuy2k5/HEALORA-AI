import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import AuthModal from '../AuthModal.jsx'
import MessageBubble from '../MessageBubble.jsx'
import { getMedicalDisclaimer } from '../../constants/medicalDisclaimer.js'

describe('product sign-in and safety rendering', () => {
  it('renders username-or-email login without a simulated Google chooser', () => {
    const html = renderToStaticMarkup(<AuthModal lang="en" />)
    expect(html).toContain('Username or email')
    expect(html).toContain('autoComplete="username"')
    expect(html).toContain('current-password')
    expect(html).not.toMatch(/simulated|Demo|google-picker/i)
  })
  it('fails closed for signup until server configuration enables a valid registration path', () => {
    const html = renderToStaticMarkup(<AuthModal initialTab="signup" lang="en" />)
    expect(html).toContain('Username')
    expect(html).toContain('type="email"')
    expect(html).toContain('maxLength="32"')
    expect(html).toContain('minLength="12"')
    expect(html).toContain('aria-label="CAPTCHA"')
    expect(html).toContain('Registration is unavailable until the configured email verification and anti-abuse requirements are ready.')
    expect(html).toContain('No account has been created.')
  })
  it('renders the disclaimer for every assistant response and loading state', () => {
    for (const props of [{ content: 'Health information' }, { content: '', streaming: true }]) {
      const html = renderToStaticMarkup(<MessageBubble role="assistant" lang="en" {...props} />)
      expect(html).toContain(getMedicalDisclaimer('en'))
    }
  })
  it('shows one disclaimer when the backend already appended it and retains real copy/rating controls', () => {
    const notice = getMedicalDisclaimer('en')
    const html = renderToStaticMarkup(<MessageBubble role="assistant" lang="en" content={`Reference information\n\n${notice}`} conversationId="c1" messageId="a1" canRate />)
    expect(html.split(notice)).toHaveLength(2)
    expect(html).toContain('Copy answer')
    expect(html).toContain('Not helpful')
    expect(html).not.toContain('coming soon')
  })
  it('rejects executable links while rendering genuine HTTPS citations', () => {
    const html = renderToStaticMarkup(<MessageBubble role="assistant" content="[bad](javascript:alert) [source](https://www.nhs.uk/symptoms/headaches/)" />)
    expect(html).not.toContain('href="javascript:')
    expect(html).toContain('href="https://www.nhs.uk/symptoms/headaches/"')
  })
})
