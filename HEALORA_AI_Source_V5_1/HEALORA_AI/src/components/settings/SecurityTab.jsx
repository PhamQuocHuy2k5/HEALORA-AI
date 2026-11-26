import { useState } from 'react'
import AccountSecurityPanel from './AccountSecurityPanel'
import ReauthenticationPanel from './ReauthenticationPanel'
export default function SecurityTab({ account, isEn, onChangePassword, onSignOut, onUpdateAccount }) {
  const [oldPassword, setOldPassword] = useState(''), [password, setPassword] = useState(''), [confirmation, setConfirmation] = useState(''), [busy, setBusy] = useState(false), [status, setStatus] = useState(''), [error, setError] = useState('')
  async function save(event) {
    event.preventDefault(); setError(''); setStatus('')
    if (password !== confirmation) { setError(isEn ? 'Passwords do not match.' : 'Mật khẩu xác nhận không khớp.'); return }
    setBusy(true)
    try { await onChangePassword({ oldPassword, newPassword: password }); setOldPassword(''); setPassword(''); setConfirmation(''); setStatus(isEn ? 'Password changed. Other sessions and refresh tokens were revoked.' : 'Đã đổi mật khẩu, thu hồi các phiên khác và refresh token cũ.') }
    catch(e) { setError(e.message) } finally { setBusy(false) }
  }
  return <section><ReauthenticationPanel account={account} isEn={isEn} />
    <div className="settings-section-box"><h3>{isEn ? 'Change password' : 'Đổi mật khẩu'}</h3>{account.hasPassword ? <form onSubmit={save} aria-busy={busy}>
      <label className="settings-field"><span>{isEn ? 'Current password' : 'Mật khẩu hiện tại'}</span><input required type="password" autoComplete="current-password" value={oldPassword} onChange={e => setOldPassword(e.target.value)} /></label>
      <label className="settings-field"><span>{isEn ? 'New password' : 'Mật khẩu mới'}</span><input required minLength={12} type="password" autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} /></label>
      <label className="settings-field"><span>{isEn ? 'Confirm new password' : 'Xác nhận mật khẩu mới'}</span><input required minLength={12} type="password" autoComplete="new-password" value={confirmation} onChange={e => setConfirmation(e.target.value)} /></label>
      <button className="btn btn--primary" disabled={busy}>{isEn ? 'Change password' : 'Đổi mật khẩu'}</button>
    </form> : <p className="settings-modal__hint">{isEn ? 'This provider-only account does not have a password. Add a verified contact email in Profile, then use Forgot password to establish a password through mailbox verification.' : 'Tài khoản dùng nhà cung cấp chưa có mật khẩu. Thêm email liên hệ đã xác minh trong Hồ sơ, rồi dùng Quên mật khẩu để thiết lập qua xác minh hộp thư.'}</p>}
    {error && <p role="alert">{error}</p>}{status && <p role="status">{status}</p>}</div>
    <AccountSecurityPanel account={account} isEn={isEn} onSignOut={onSignOut} onUpdateAccount={onUpdateAccount} />
  </section>
}
