import { useEffect, useRef, useState } from 'react'
import { getGoogleClientId } from '../utils/googleAuthConfig'
import { apiRequest } from '../services/api'
let loader
function loadGoogle() {
  if (window.google?.accounts?.id) return Promise.resolve(window.google.accounts.id)
  loader ||= new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://accounts.google.com/gsi/client'
    script.async = true
    script.onload = () => window.google?.accounts?.id ? resolve(window.google.accounts.id) : reject(new Error('Google unavailable'))
    script.onerror = () => { loader = null; reject(new Error('Google unavailable')) }
    document.head.appendChild(script)
  })
  return loader
}
export default function GoogleAuthButton({ onCredential, onError, purpose = 'signin', lang = 'vi' }) {
  const container = useRef(null)
  const callback = useRef(onCredential); callback.current = onCredential
  const errorCallback = useRef(onError); errorCallback.current = onError
  const [attempt, setAttempt] = useState(0)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let cancelled = false
    setFailed(false)
    Promise.all([loadGoogle(), apiRequest(`/api/auth/oauth/challenge?provider=google&purpose=${purpose}`)])
      .then(([api, { nonce }]) => {
        if (cancelled || !container.current) return
        api.initialize({ client_id: getGoogleClientId(), nonce,
          callback: response => {
            Promise.resolve(callback.current?.(response.credential, nonce)).finally(() => { if (!cancelled) setAttempt(value => value + 1) })
          },
        })
        container.current.replaceChildren()
        api.renderButton(container.current, { type: 'standard', theme: 'outline', size: 'large', text: 'continue_with',
          shape: 'pill', width: Math.min(360, container.current.clientWidth || 300), locale: lang })
      }).catch(() => { if (!cancelled) { setFailed(true); errorCallback.current?.(lang === 'en' ? 'Google login is unavailable.' : 'Đăng nhập Google hiện chưa khả dụng.') } })
    return () => { cancelled = true }
  }, [purpose, lang, attempt])
  return <div className="google-auth-button" ref={container}>{failed && <button type="button" onClick={() => setAttempt(value => value + 1)}>{lang === 'en' ? 'Retry Google' : 'Thử lại Google'}</button>}</div>
}