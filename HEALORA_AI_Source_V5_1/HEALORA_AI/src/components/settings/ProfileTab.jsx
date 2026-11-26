import { useEffect, useState } from 'react'
import { apiRequest } from '../../services/api'
import ReauthenticationPanel from './ReauthenticationPanel'
import UserAvatar from '../UserAvatar'
import TurnstileWidget from '../TurnstileWidget'

export default function ProfileTab({ account, isEn, onUpdateAccount, onDirtyChange }) {
  const [name, setName] = useState(account.name || ''), [username, setUsername] = useState(account.username || ''), [avatarStyle, setAvatarStyle] = useState(account.avatarStyle || 'provider')
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [status, setStatus] = useState(''), [config, setConfig] = useState({})
  const [email, setEmail] = useState(''), [code, setCode] = useState(''), [captcha, setCaptcha] = useState(''), [reset, setReset] = useState(0), [deadline, setDeadline] = useState(0), [resendAt, setResendAt] = useState(0), [now, setNow] = useState(Date.now())
  const dirty = name !== (account.name || '') || username !== (account.username || '') || avatarStyle !== (account.avatarStyle || 'provider')
  useEffect(() => { onDirtyChange?.(dirty || Boolean(email)); return () => onDirtyChange?.(false) }, [dirty, email, onDirtyChange])
  useEffect(() => { let cancelled = false; apiRequest('/api/auth/config').then(data => { if (!cancelled) setConfig(data) }).catch(() => {}); const timer = setInterval(() => setNow(Date.now()), 1000); return () => { cancelled = true; clearInterval(timer) } }, [])
  async function save(event) {
    event.preventDefault(); setBusy(true); setError(''); setStatus('')
    try { const result = await apiRequest('/api/account/profile', { method: 'PATCH', body: JSON.stringify({ name, ...(username.trim() || account.username ? { username } : {}), avatarStyle }) }); onUpdateAccount(result.user); setName(result.user.name); setUsername(result.user.username || ''); setAvatarStyle(result.user.avatarStyle || 'provider'); setStatus(isEn ? 'Profile saved in your account.' : 'Đã lưu hồ sơ trong tài khoản.') }
    catch (e) { setError(e.message) } finally { setBusy(false) }
  }
  async function emailAction(confirming) {
    setBusy(true); setError(''); setStatus('')
    try { const result = await apiRequest('/api/account/email-change/' + (confirming ? 'confirm' : 'request'), { method: 'POST', body: JSON.stringify(confirming ? { email, code } : { email, captchaToken: captcha }) })
      if (confirming) { onUpdateAccount(result.user); setEmail(''); setCode(''); setDeadline(0); setStatus(isEn ? 'Email verified and changed. Other sessions were revoked.' : 'Đã xác minh và đổi email. Các phiên khác đã bị thu hồi.') }
      else { setDeadline(Date.now() + result.expiresIn * 1000); setResendAt(Date.now() + result.resendAfter * 1000); setStatus(result.message) }
    } catch(e) { setError(e.message) } finally { setBusy(false); setCaptcha(''); setReset(value => value + 1) }
  }
  return <section aria-busy={busy}>
    <ReauthenticationPanel account={account} isEn={isEn} />
    {error && <p role="alert" className="settings-alert">{error}</p>}{status && <p role="status">{status}</p>}
    <form onSubmit={save} className="settings-section-box"><div className="profile-heading"><UserAvatar account={{ ...account, name, avatarStyle }} /><div><h3>{isEn ? 'Your profile' : 'Hồ sơ của bạn'}</h3><span>{account.role === 'admin' ? 'Admin' : 'User'} · {account.planId}</span></div></div>
      <label className="settings-field"><span>{isEn ? 'Full name' : 'Họ và tên'}</span><input required maxLength={100} value={name} onChange={e => setName(e.target.value)} autoComplete="name" /></label>
      <label className="settings-field"><span>Username</span><input required={Boolean(account.username)} minLength={3} maxLength={32} pattern="[A-Za-z0-9][A-Za-z0-9_.\-]{2,31}" value={username} onChange={e => setUsername(e.target.value)} autoComplete="username" /></label>
      <p className="settings-modal__hint">{isEn ? 'Username is unique, case-insensitive and can change once every 30 days after recent authentication.' : 'Username là duy nhất, không phân biệt hoa/thường và được đổi một lần trong 30 ngày sau xác thực gần đây.'}</p>
      <label className="settings-field"><span>{isEn ? 'Avatar' : 'Ảnh đại diện'}</span><select value={avatarStyle} onChange={e => setAvatarStyle(e.target.value)}><option value="provider">{isEn ? 'Provider image / initials' : 'Ảnh nhà cung cấp / chữ viết tắt'}</option><option value="blue">{isEn ? 'Blue initials' : 'Chữ viết tắt xanh dương'}</option><option value="teal">{isEn ? 'Teal initials' : 'Chữ viết tắt xanh ngọc'}</option><option value="navy">{isEn ? 'Navy initials' : 'Chữ viết tắt navy'}</option></select></label>
      <p className="settings-modal__hint">{isEn ? 'File uploads are not offered. Choose initials or an existing verified provider image.' : 'Không cung cấp tải tệp lên. Bạn có thể chọn chữ viết tắt hoặc ảnh có sẵn từ nhà cung cấp đã xác thực.'}</p>
      <button className="btn btn--primary" disabled={busy || !dirty}>{isEn ? 'Save profile' : 'Lưu hồ sơ'}</button>{dirty && <span className="unsaved-note">{isEn ? 'Unsaved changes' : 'Thay đổi chưa lưu'}</span>}
    </form>
    <div className="settings-section-box"><h3>{isEn ? 'Account details' : 'Thông tin tài khoản'}</h3><dl className="account-details"><div><dt>Email</dt><dd>{account.email || (isEn ? 'Not provided' : 'Chưa có')}</dd></div><div><dt>{isEn ? 'Email status' : 'Trạng thái email'}</dt><dd>{account.emailVerified ? (isEn ? 'Verified' : 'Đã xác minh') : (isEn ? 'Not recorded as verified' : 'Chưa ghi nhận xác minh')}</dd></div><div><dt>{isEn ? 'Created' : 'Ngày tạo'}</dt><dd>{account.createdAt ? new Date(account.createdAt).toLocaleString(isEn ? 'en-US' : 'vi-VN') : (isEn ? 'Not recorded' : 'Chưa ghi nhận')}</dd></div><div><dt>{isEn ? 'Status' : 'Trạng thái'}</dt><dd>{account.status || 'active'}</dd></div></dl></div>
    <form className="settings-section-box" onSubmit={e => { e.preventDefault(); emailAction(Boolean(deadline)) }}><h3>{isEn ? 'Verify and change email' : 'Xác minh và đổi email'}</h3><p className="settings-modal__hint">{isEn ? 'Your existing email remains unchanged until the new mailbox OTP is verified. Recent identity verification is required.' : 'Email hiện tại được giữ nguyên đến khi OTP của hộp thư mới được xác minh. Cần xác thực danh tính gần đây.'}</p>
      <label className="settings-field"><span>{isEn ? 'New email' : 'Email mới'}</span><input type="email" required maxLength={254} value={email} onChange={e => { setEmail(e.target.value); setDeadline(0); setCode('') }} /></label>
      {deadline > 0 && <><label className="settings-field"><span>{isEn ? 'Six-digit code' : 'Mã sáu chữ số'}</span><input inputMode="numeric" pattern="[0-9]{6}" required maxLength={6} value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} autoComplete="one-time-code" /></label><p role="status">{Math.max(0, Math.ceil((deadline - now) / 1000))}s · {isEn ? 'Code validity remaining' : 'Thời gian còn hiệu lực'}</p></>}
      <TurnstileWidget siteKey={config.turnstileSiteKey} action="email_change" onToken={setCaptcha} resetKey={reset} lang={isEn ? 'en' : 'vi'} />
      {!config.emailVerificationAvailable && <p role="status">{isEn ? 'SMTP verification is unavailable until configured.' : 'Xác minh qua SMTP chưa khả dụng khi chưa được cấu hình.'}</p>}
      <button className="btn btn--primary" disabled={busy || !config.emailVerificationAvailable || (deadline ? code.length !== 6 || now >= deadline : !captcha)}>{deadline ? (isEn ? 'Confirm new email' : 'Xác nhận email mới') : (isEn ? 'Send verification code' : 'Gửi mã xác minh')}</button>
      {deadline > 0 && <button type="button" disabled={busy || now < resendAt || !captcha} onClick={() => emailAction(false)}>{isEn ? 'Resend' : 'Gửi lại'} {Math.max(0, Math.ceil((resendAt - now) / 1000))}s</button>}
    </form>
  </section>
}
