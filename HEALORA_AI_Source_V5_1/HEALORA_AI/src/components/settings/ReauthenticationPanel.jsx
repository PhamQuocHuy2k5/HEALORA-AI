import { useEffect, useState } from 'react'
import { apiRequest } from '../../services/api'
import GoogleAuthButton from '../GoogleAuthButton'
import FacebookAuthButton from '../FacebookAuthButton'
import TurnstileWidget from '../TurnstileWidget'
import { setDynamicGoogleClientId } from '../../utils/googleAuthConfig'

export default function ReauthenticationPanel({ account, isEn, onVerified }) {
  const [config, setConfig] = useState({}), [password, setPassword] = useState(''), [captcha, setCaptcha] = useState('')
  const [risk, setRisk] = useState(false), [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [reset, setReset] = useState(0)
  const lang = isEn ? 'en' : 'vi'
  useEffect(() => { let cancelled = false; apiRequest('/api/auth/config').then(data => {
    if (cancelled) return; setConfig(data); if (data.googleClientId) setDynamicGoogleClientId(data.googleClientId)
  }).catch(() => {}); return () => { cancelled = true } }, [])
  async function verify(path, body) {
    setBusy(true); setMessage('')
    try { await apiRequest(path, { method: 'POST', body: JSON.stringify(body) }); setPassword(''); setMessage(isEn ? 'Identity verified for the next five minutes.' : 'Đã xác thực danh tính trong năm phút tiếp theo.'); onVerified?.() }
    catch (error) { setMessage(error.message); if (error.code?.startsWith('CAPTCHA')) setRisk(true) }
    finally { setBusy(false); setCaptcha(''); setReset(value => value + 1) }
  }
  return <details className="settings-section-box reauthentication-panel"><summary>{isEn ? 'Verify identity for sensitive changes' : 'Xác thực danh tính cho thay đổi nhạy cảm'}</summary>
    <p className="settings-modal__hint">{isEn ? 'A recent sign-in or reauthentication is required for email changes, username changes, data export, account deletion and linked accounts.' : 'Đổi email, username, xuất dữ liệu cá nhân, xóa tài khoản và thay đổi liên kết cần lần đăng nhập hoặc xác thực lại gần đây.'}</p>
    {account.hasPassword ? <form onSubmit={e => { e.preventDefault(); verify('/api/auth/reauth', { password, captchaToken: captcha }) }}>
      <label className="settings-field"><span>{isEn ? 'Current password' : 'Mật khẩu hiện tại'}</span><input type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} required maxLength={72} /></label>
      {risk && <TurnstileWidget siteKey={config.turnstileSiteKey} action="reauth" onToken={setCaptcha} resetKey={reset} lang={lang} />}
      <button className="btn btn--primary" disabled={busy || !password || (risk && !captcha)}>{isEn ? 'Verify identity' : 'Xác thực danh tính'}</button>
    </form> : <div>
      {account.linkedProviders?.includes('google') && config.googleClientId && <GoogleAuthButton purpose="reauth" lang={lang} onError={setMessage} onCredential={(credential, nonce) => verify('/api/auth/reauth/google', { credential, nonce })} />}
      {account.linkedProviders?.includes('facebook') && config.facebookAppId && <FacebookAuthButton purpose="reauth" appId={config.facebookAppId} version={config.facebookGraphVersion} lang={lang} onError={setMessage} onCredential={(accessToken, nonce) => verify('/api/auth/reauth/facebook', { accessToken, nonce })} />}
      {!config.googleClientId && !config.facebookAppId && <p role="status">{isEn ? 'Provider reauthentication is unavailable until its credentials are configured.' : 'Xác thực lại bằng nhà cung cấp chưa khả dụng khi thiếu cấu hình.'}</p>}
    </div>}
    {message && <p role="status">{message}</p>}
  </details>
}
