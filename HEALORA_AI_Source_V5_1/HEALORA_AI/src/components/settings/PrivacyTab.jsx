import { useState } from 'react'
import { apiRequest } from '../../services/api'
import { downloadSensitiveData } from '../../services/sensitiveDownload'
import ReauthenticationPanel from './ReauthenticationPanel'
import SupportAccessPanel from './SupportAccessPanel'
export default function PrivacyTab({ account, isEn, onDeleteAccount, onClose, onHistoryCleared }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [status, setStatus] = useState(''), [deleting, setDeleting] = useState(false), [confirmation, setConfirmation] = useState('')
  async function run(fn, success) { setBusy(true); setError(''); setStatus(''); try { if (await fn() !== false) setStatus(success) } catch(e) { setError(e.message) } finally { setBusy(false) } }
  async function clearHistory() {
    if (window.prompt(isEn ? 'Type DELETE_HISTORY to permanently delete all saved conversations:' : 'Nhập DELETE_HISTORY để xóa vĩnh viễn toàn bộ lịch sử đã lưu:') !== 'DELETE_HISTORY') return
    await run(async () => { await apiRequest('/api/account/data/history', { method: 'DELETE', body: JSON.stringify({ confirmation: 'DELETE_HISTORY' }) }); onHistoryCleared?.() }, isEn ? 'Saved conversation history cleared.' : 'Đã xóa lịch sử hội thoại đã lưu.')
  }
  async function removeAccount(e) {
    e.preventDefault(); if (confirmation !== 'DELETE') return
    if (!window.confirm(isEn ? 'Permanently delete this account and the data described below?' : 'Xác nhận xóa vĩnh viễn tài khoản và dữ liệu được mô tả bên dưới?')) return
    await run(async () => { await onDeleteAccount(); onClose() }, isEn ? 'Account deleted.' : 'Đã xóa tài khoản.')
  }
  return <section aria-busy={busy}><ReauthenticationPanel account={account} isEn={isEn} />
    <SupportAccessPanel isEn={isEn} />
    {error && <p role="alert">{error}</p>}{status && <p role="status">{status}</p>}
    <div className="settings-section-box"><h3>{isEn ? 'Export your data' : 'Xuất dữ liệu của bạn'}</h3><p>{isEn ? 'The JSON export contains your account profile, conversations, personal memory, preferences, feedback and public transaction records. It contains sensitive health information, with no passwords, tokens or another user’s data.' : 'Bản JSON gồm hồ sơ, hội thoại, trí nhớ cá nhân, tùy chọn, phản hồi và thông tin giao dịch công khai của riêng bạn. Tệp chứa dữ liệu sức khỏe nhạy cảm; không gồm mật khẩu, token hoặc dữ liệu người khác.'}</p><button disabled={busy} onClick={() => run(() => downloadSensitiveData('/api/account/data/export', 'HEALORA_AI_Personal_Data.json', isEn ? 'en' : 'vi'), isEn ? 'Data export completed.' : 'Đã xuất dữ liệu.')}>{isEn ? 'Export my data (JSON)' : 'Xuất dữ liệu của tôi (JSON)'}</button></div>
    <div className="settings-section-box"><h3>{isEn ? 'Conversation history' : 'Lịch sử hội thoại'}</h3><p>{isEn ? 'Deleting history does not automatically delete personal memory. Manage memory separately in the Memory section.' : 'Xóa lịch sử không tự xóa trí nhớ cá nhân. Bạn quản lý và xóa trí nhớ trong nhóm Trí nhớ sức khỏe.'}</p><button disabled={busy} onClick={clearHistory}>{isEn ? 'Delete all saved conversations' : 'Xóa toàn bộ hội thoại đã lưu'}</button></div>
    <div className="settings-section-box settings-section-box--danger"><h3>{isEn ? 'Delete account' : 'Xóa tài khoản'}</h3><p>{isEn ? 'Deletion removes your account, OAuth links, sessions, OTP challenges, conversations, personal memories, feedback and local subscription records. Payment records and security events are retained with anonymized references under the stated retention policy.' : 'Thao tác xóa tài khoản, liên kết OAuth, phiên, OTP, hội thoại, trí nhớ, phản hồi và đăng ký gói cục bộ. Bản ghi thanh toán và sự kiện bảo mật được giữ với tham chiếu đã ẩn danh theo chính sách lưu giữ.'}</p>
      {!deleting ? <button disabled={busy} onClick={() => setDeleting(true)}>{isEn ? 'Review account deletion' : 'Xem và xác nhận xóa tài khoản'}</button> : <form onSubmit={removeAccount}><label className="settings-field"><span>{isEn ? 'Type DELETE to confirm' : 'Nhập DELETE để xác nhận'}</span><input value={confirmation} onChange={e => setConfirmation(e.target.value)} autoComplete="off" required pattern="DELETE" /></label><button className="btn btn--danger-outline" disabled={busy || confirmation !== 'DELETE'}>{isEn ? 'Permanently delete account' : 'Xóa tài khoản vĩnh viễn'}</button><button type="button" onClick={() => { setDeleting(false); setConfirmation('') }}>{isEn ? 'Cancel' : 'Hủy'}</button></form>}
    </div><p><a href="/privacy-policy">{isEn ? 'Draft privacy information' : 'Bản dự thảo thông tin quyền riêng tư'}</a> · <a href="/terms">{isEn ? 'Draft terms' : 'Điều khoản dự thảo'}</a></p>
  </section>
}
