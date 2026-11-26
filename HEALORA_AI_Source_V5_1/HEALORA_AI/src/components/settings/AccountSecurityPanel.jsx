import { useEffect, useState } from 'react'
import { apiRequest } from '../../services/api'
import GoogleAuthButton from '../GoogleAuthButton'
import FacebookAuthButton from '../FacebookAuthButton'
import { setDynamicGoogleClientId } from '../../utils/googleAuthConfig'

export default function AccountSecurityPanel({ account, isEn, onSignOut, onUpdateAccount }) {
  const [config, setConfig] = useState({})
  const [user, setUser] = useState(account)
  const [sessions, setSessions] = useState([])
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const [events, setEvents] = useState([])
  const lang = isEn ? 'en' : 'vi'
  async function loadSessions() {
    const data = await apiRequest('/api/auth/sessions'); setSessions(data.sessions)
  }
  useEffect(() => {
    let cancelled = false
    Promise.all([apiRequest('/api/auth/config'), apiRequest('/api/auth/sessions'), apiRequest('/api/account/security-events')]).then(([cfg, data, audit]) => {
      if (cancelled) return
      setConfig(cfg); setSessions(data.sessions)
      setEvents(audit.events)
      if (cfg.googleClientId) setDynamicGoogleClientId(cfg.googleClientId)
    }).catch(error => { if (!cancelled) setStatus(error.message) })
    return () => { cancelled = true }
  }, [])
  async function link(provider, credential, nonce) {
    setBusy(true); setStatus('')
    try {
      const { user } = await apiRequest(`/api/auth/identities/${provider}`, { method: 'POST', body: JSON.stringify({
        ...(provider === 'google' ? { credential } : { accessToken: credential }), nonce,
      }) })
      setUser(user); onUpdateAccount?.(user); setStatus(isEn ? 'Account linked successfully.' : 'Liên kết tài khoản thành công.')
    } catch (error) { setStatus(error.message) }
    finally { setBusy(false) }
  }
  async function unlink(provider) {
    setBusy(true)
    try {
      const { user } = await apiRequest(`/api/auth/identities/${provider}`, { method: 'DELETE' })
      setUser(user); onUpdateAccount?.(user); setStatus(isEn ? 'Account unlinked.' : 'Đã hủy liên kết tài khoản.')
    } catch (error) { setStatus(error.message) }
    finally { setBusy(false) }
  }
  async function revoke(session) {
    setBusy(true)
    try {
      await apiRequest(`/api/auth/sessions/${encodeURIComponent(session.id)}`, { method: 'DELETE' })
      if (session.current) await onSignOut?.()
      else await loadSessions()
    } catch (error) { setStatus(error.message) }
    finally { setBusy(false) }
  }
  return <section className="account-security-panel" aria-busy={busy}>
    <h3>{isEn ? 'Linked accounts & active sessions' : 'Tài khoản liên kết và phiên đăng nhập'}</h3>
    <p>{isEn ? 'Link changes require a login within the last 5 minutes. The final sign-in method cannot be removed.' : 'Thay đổi liên kết yêu cầu đăng nhập trong 5 phút gần nhất. Không thể hủy phương thức đăng nhập cuối cùng.'}</p>
    {status && <p role="status">{status}</p>}
    {['google', 'facebook'].map(provider => <div className="auth-linked-provider" key={provider}>
      <strong>{provider === 'google' ? 'Google' : 'Facebook'}</strong>
      {user.linkedProviders?.includes(provider)
        ? <button type="button" disabled={busy} onClick={() => unlink(provider)}>{isEn ? 'Unlink' : 'Hủy liên kết'}</button>
        : provider === 'google' && config.googleClientId
          ? <GoogleAuthButton purpose="link" lang={lang} onError={setStatus} onCredential={(credential, nonce) => link('google', credential, nonce)} />
          : provider === 'facebook' && config.facebookAppId
            ? <FacebookAuthButton purpose="link" appId={config.facebookAppId} version={config.facebookGraphVersion} lang={lang} onError={setStatus} onCredential={(token, nonce) => link('facebook', token, nonce)} />
            : <span>{isEn ? 'Not configured' : 'Chưa được cấu hình'}</span>}
    </div>)}
    <h4>{isEn ? 'Active sessions' : 'Phiên đang hoạt động'}</h4>
    <ul className="auth-session-list">{sessions.map(session => <li key={session.id}>
      <span>{session.current ? (isEn ? 'This session' : 'Phiên hiện tại') : (isEn ? 'Other session' : 'Phiên khác')} — {session.deviceLabel || (isEn ? 'Device not recorded' : 'Chưa ghi nhận thiết bị')}<small>{isEn ? 'Signed in' : 'Đăng nhập'}: {new Date(session.authenticatedAt || session.createdAt).toLocaleString(isEn ? 'en-US' : 'vi-VN')} · {isEn ? 'Expires' : 'Hết hạn'}: {new Date(session.expiresAt).toLocaleString(isEn ? 'en-US' : 'vi-VN')}</small></span>
      <button type="button" disabled={busy} onClick={() => revoke(session)}>{isEn ? 'Revoke' : 'Thu hồi'}</button>
    </li>)}</ul>
    <p className="settings-modal__hint">{isEn ? 'Device labels are inferred only from the supplied User-Agent; unrecorded data is not invented.' : 'Nhãn thiết bị chỉ dựa trên User-Agent được gửi lên; dữ liệu chưa ghi nhận không được tạo giả.'}</p>
    <button type="button" disabled={busy} onClick={async () => { setBusy(true); try { await apiRequest('/api/auth/sessions/revoke-all', { method: 'POST' }); await onSignOut?.() } catch(error) { setStatus(error.message) } finally { setBusy(false) } }}>{isEn ? 'Sign out all devices' : 'Đăng xuất tất cả thiết bị'}</button>
    <button type="button" disabled={busy} onClick={async () => { setBusy(true); try { const result = await apiRequest('/api/auth/session/refresh', { method: 'POST' }); onUpdateAccount?.(result.user); await loadSessions(); setStatus(isEn ? 'Current session rotated. The previous token is revoked; its absolute expiry is preserved.' : 'Đã đổi mã phiên hiện tại và thu hồi mã cũ; giữ nguyên hạn kết thúc tối đa.') } catch(error) { setStatus(error.message) } finally { setBusy(false) } }}>{isEn ? 'Rotate current web session' : 'Đổi mã phiên web hiện tại'}</button>
    <h4>{isEn ? 'Recent security activity' : 'Hoạt động bảo mật gần đây'}</h4>
    {events.length === 0 ? <p>{isEn ? 'No recorded security events.' : 'Chưa có sự kiện bảo mật được ghi nhận.'}</p> : <ul className="account-event-list">{events.slice(0, 20).map(event => <li key={event.id}><span>{event.action}</span><time>{new Date(event.createdAt).toLocaleString(isEn ? 'en-US' : 'vi-VN')}</time></li>)}</ul>}
  </section>
}
