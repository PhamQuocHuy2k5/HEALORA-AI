import { useEffect, useRef, useState } from 'react'

let loader
function loadTurnstile() {
  if (window.turnstile) return Promise.resolve(window.turnstile)
  loader ||= new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    script.async = true
    script.onload = () => window.turnstile ? resolve(window.turnstile) : reject(new Error('CAPTCHA unavailable'))
    script.onerror = () => { loader = null; reject(new Error('CAPTCHA unavailable')) }
    document.head.appendChild(script)
  })
  return loader
}
export default function TurnstileWidget({ siteKey, action, resetKey = 0, onToken, lang = 'vi' }) {
  const container = useRef(null)
  const callback = useRef(onToken); callback.current = onToken
  const [error, setError] = useState(false)
  useEffect(() => {
    let cancelled = false, widget, api
    callback.current?.(''); setError(false)
    if (siteKey) loadTurnstile().then(service => {
      if (cancelled || !container.current) return
      api = service
      widget = service.render(container.current, { sitekey: siteKey, action, size: container.current.clientWidth < 300 ? 'compact' : 'flexible', language: lang,
        callback: token => callback.current?.(token),
        'expired-callback': () => callback.current?.(''),
        'error-callback': () => { callback.current?.(''); setError(true) },
      })
    }).catch(() => { if (!cancelled) setError(true) })
    return () => { cancelled = true; if (widget !== undefined) api?.remove(widget) }
  }, [siteKey, action, resetKey, lang])
  return <div className="auth-captcha" aria-label="CAPTCHA">
    <div ref={container} />
    {(!siteKey || error) && <p role="status">{lang === 'en' ? 'CAPTCHA is unavailable. Please try again later.' : 'CAPTCHA hiện chưa khả dụng. Vui lòng thử lại sau.'}</p>}
  </div>
}
