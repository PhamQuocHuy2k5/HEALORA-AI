import { useState } from 'react'
import { apiRequest } from '../services/api'

let loader
function loadFacebook(appId, version) {
  if (window.FB) return Promise.resolve(window.FB)
  loader ||= new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://connect.facebook.net/en_US/sdk.js'
    script.async = true
    script.onload = () => {
      if (!window.FB) return reject(new Error('Facebook SDK unavailable'))
      window.FB.init({ appId, version, cookie: false, xfbml: false })
      resolve(window.FB)
    }
    script.onerror = () => { loader = null; reject(new Error('Facebook SDK unavailable')) }
    document.head.appendChild(script)
  })
  return loader
}
export default function FacebookAuthButton({ appId, version, onCredential, onError, purpose = 'signin', lang = 'vi' }) {
  const [loading, setLoading] = useState(false)
  const [ready, setReady] = useState(null)
  const [challenge, setChallenge] = useState(null)
  // Preparing the SDK/challenge on focus keeps FB.login in the direct click
  // gesture, so browsers do not block the provider popup after an await.
  async function prepare() {
    if (ready || loading || !appId) return
    setLoading(true)
    try {
      const [sdk, data] = await Promise.all([loadFacebook(appId, version), apiRequest(`/api/auth/oauth/challenge?provider=facebook&purpose=${purpose}`)])
      setReady(sdk); setChallenge(data.nonce)
    } catch (error) { onError?.(error.message) }
    finally { setLoading(false) }
  }
  function login() {
    if (!ready) { prepare(); return }
    setLoading(true)
    ready.login(response => {
      if (!response.authResponse?.accessToken) {
        setLoading(false); setReady(null)
        onError?.(lang === 'en' ? 'Facebook login was cancelled or permission was denied.' : 'Đăng nhập Facebook bị hủy hoặc chưa được cấp quyền.')
        return
      }
      Promise.resolve(onCredential(response.authResponse.accessToken, challenge)).finally(() => { setLoading(false); setReady(null); setChallenge(null) })
    }, { scope: 'public_profile,email', auth_type: 'rerequest' })
  }
  return <button type="button" className="social-auth-button social-auth-button--facebook" disabled={!appId || loading}
    onFocus={prepare} onPointerEnter={prepare} onClick={login}>
    {loading ? (lang === 'en' ? 'Preparing Facebook…' : 'Đang chuẩn bị Facebook…') : ready
      ? (lang === 'en' ? 'Continue with Facebook' : 'Tiếp tục với Facebook')
      : (lang === 'en' ? 'Facebook login' : 'Đăng nhập Facebook')}
  </button>
}
