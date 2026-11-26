import { useEffect, useState } from 'react'
import { apiRequest } from '../../services/api'
const labels = {
  login: ['Đăng nhập tài khoản', 'Account sign-in'], password_changed: ['Đã thay đổi mật khẩu', 'Password changed'], email_changed: ['Đã thay đổi email', 'Email changed'],
  account_status_changed: ['Trạng thái tài khoản thay đổi', 'Account status changed'], role_changed: ['Quyền tài khoản thay đổi', 'Account role changed'],
  admin_conversation_view: ['Hội thoại được quản trị viên xem theo sự đồng ý', 'An administrator reviewed a consented conversation'], feedback_replied: ['Quản trị viên đã phản hồi yêu cầu', 'An administrator replied to your feedback'],
  payment_success: ['Giao dịch đã được xác minh thành công', 'Payment verified successfully'], payment_failed: ['Giao dịch thất bại hoặc bị hủy', 'Payment failed or cancelled'],
}
export default function NotificationsTab({ account, isEn, onUpdateAccount }) {
  const defaults = { securityNotifications: account.preferences?.securityNotifications !== false, feedbackNotifications: account.preferences?.feedbackNotifications !== false, billingNotifications: account.preferences?.billingNotifications !== false }
  const [prefs, setPrefs] = useState(defaults), [items, setItems] = useState([]), [loading, setLoading] = useState(true), [busy, setBusy] = useState(false), [error, setError] = useState(''), [status, setStatus] = useState('')
  async function load() { setLoading(true); setError(''); try { setItems((await apiRequest('/api/account/notifications')).notifications) } catch(e) { setError(e.message) } finally { setLoading(false) } }
  useEffect(() => { load() }, [])
  async function save(e) { e.preventDefault(); setBusy(true); setError(''); try { const result = await apiRequest('/api/account/preferences', { method: 'PATCH', body: JSON.stringify(prefs) }); onUpdateAccount(result.user); await load(); setStatus(isEn ? 'In-app notification preferences saved.' : 'Đã lưu tùy chọn thông báo trong ứng dụng.') } catch(e) { setError(e.message) } finally { setBusy(false) } }
  return <section aria-busy={loading || busy}><p className="settings-modal__hint">{isEn ? 'This center shows recorded events inside HEALORA only. It does not claim email or push delivery.' : 'Trung tâm này hiển thị các sự kiện đã ghi nhận trong HEALORA. Không tuyên bố đã gửi email hoặc push notification.'}</p>
    <form onSubmit={save} className="settings-section-box"><h3>{isEn ? 'Notification preferences' : 'Tùy chọn thông báo'}</h3>{[['securityNotifications','Bảo mật tài khoản','Account security'],['feedbackNotifications','Phản hồi từ Admin','Admin replies'],['billingNotifications','Kết quả giao dịch','Transaction updates']].map(([key,vi,en]) => <label key={key} className="setting-check"><input type="checkbox" checked={prefs[key]} onChange={e => setPrefs(prev => ({ ...prev, [key]: e.target.checked }))} />{isEn ? en : vi}</label>)}<button className="btn btn--primary" disabled={busy}>{isEn ? 'Save notification preferences' : 'Lưu tùy chọn thông báo'}</button></form>
    {error && <p role="alert">{error}</p>}{status && <p role="status">{status}</p>}<button disabled={loading} onClick={load}>{isEn ? 'Refresh notifications' : 'Tải lại thông báo'}</button>
    {loading ? <p role="status">{isEn ? 'Loading…' : 'Đang tải…'}</p> : !error && (items.length ? <ul className="notification-list">{items.map(item => <li key={item.type + item.id}><strong>{labels[item.action]?.[isEn ? 1 : 0] || item.action}</strong><time>{new Date(item.at).toLocaleString(isEn ? 'en-US' : 'vi-VN')}</time>{item.type === 'feedback' && <span>{isEn ? 'Open Help & Feedback to read the reply.' : 'Mở Trợ giúp và phản hồi để xem nội dung trả lời.'}</span>}</li>)}</ul> : <p>{isEn ? 'No notifications recorded.' : 'Chưa có thông báo được ghi nhận.'}</p>)}
  </section>
}
