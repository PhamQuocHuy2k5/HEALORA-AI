import { useEffect, useState } from 'react'
import { apiRequest } from '../../services/api'
export default function PersonalizationTab({ theme, lang, isEn, onUpdateAccount, onApplyPreferences, onDirtyChange }) {
  const [mode, setMode] = useState(theme), [language, setLanguage] = useState(lang), [busy, setBusy] = useState(false), [status, setStatus] = useState(''), [error, setError] = useState('')
  const dirty = mode !== theme || language !== lang
  useEffect(() => { onDirtyChange?.(dirty); return () => onDirtyChange?.(false) }, [dirty, onDirtyChange])
  async function save(e) {
    e.preventDefault(); setBusy(true); setError(''); setStatus('')
    try { const result = await apiRequest('/api/account/preferences', { method: 'PATCH', body: JSON.stringify({ theme: mode, language }) }); onUpdateAccount(result.user); onApplyPreferences({ theme: mode, language }); setStatus(isEn ? 'Saved to your account and this device.' : 'Đã lưu vào tài khoản và thiết bị này.') }
    catch(e) { setError(e.message) } finally { setBusy(false) }
  }
  return <form onSubmit={save} className="settings-section-box" aria-busy={busy}><h3>{isEn ? 'Appearance & language' : 'Giao diện và ngôn ngữ'}</h3><p className="settings-modal__hint">{isEn ? 'Your choice applies to Landing, Chat, Authentication, Settings and the Admin Dashboard. System mode follows your operating system.' : 'Lựa chọn được áp dụng cho Landing, Chat, Authentication, Settings và Dashboard. Chế độ hệ thống tự theo giao diện của hệ điều hành.'}</p>
    <label className="settings-field"><span>{isEn ? 'Theme' : 'Giao diện'}</span><select value={mode} onChange={e => setMode(e.target.value)}><option value="light">{isEn ? 'Light' : 'Sáng'}</option><option value="dark">{isEn ? 'Dark' : 'Tối'}</option><option value="system">{isEn ? 'System' : 'Theo hệ thống'}</option></select></label>
    <label className="settings-field"><span>{isEn ? 'Language' : 'Ngôn ngữ'}</span><select value={language} onChange={e => setLanguage(e.target.value)}><option value="vi">Tiếng Việt</option><option value="en">English</option></select></label>
    <button className="btn btn--primary" disabled={busy || !dirty}>{isEn ? 'Save personalization' : 'Lưu cá nhân hóa'}</button>{dirty && <span className="unsaved-note">{isEn ? 'Unsaved changes' : 'Thay đổi chưa lưu'}</span>}
    {error && <p role="alert">{error}</p>}{status && <p role="status">{status}</p>}
    <small className="settings-modal__hint">{isEn ? 'Signed-in account preferences take precedence when you sign in. Local choices are retained for guests.' : 'Khi đăng nhập, ưu tiên tùy chọn của tài khoản. Khách dùng lựa chọn đã lưu trên thiết bị.'}</small>
  </form>
}
