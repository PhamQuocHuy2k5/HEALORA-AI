import { useEffect, useState } from 'react'
import { apiRequest } from '../../services/api'
export default function SupportAccessPanel({ isEn }) {
  const [items, setItems] = useState([]), [error, setError] = useState(''), [busy, setBusy] = useState(false)
  async function load() { const result = await apiRequest('/api/account/support-access'); setItems(result.conversations) }
  useEffect(() => { load().catch(e => setError(e.message)) }, [])
  async function change(item, grant) {
    if (grant && !window.confirm(isEn ? 'Allow an administrator to read ALL messages in this one conversation for 24 hours? Personal memory and other conversations remain private.' : 'Cho phép quản trị viên đọc TOÀN BỘ tin nhắn của riêng hội thoại này trong 24 giờ? Trí nhớ cá nhân và hội thoại khác vẫn được giữ riêng tư.')) return
    setBusy(true); setError('')
    try { await apiRequest('/api/account/support-access/' + encodeURIComponent(item.id), { method: 'PATCH', body: JSON.stringify({ grant }) }); await load() }
    catch(e) { setError(e.message) } finally { setBusy(false) }
  }
  return <div className="settings-section-box"><h3>{isEn ? 'Conversation support access' : 'Quyền đọc hội thoại để hỗ trợ'}</h3><p>{isEn ? 'Administrators cannot read your conversations by default. You can grant access to one selected conversation for 24 hours and revoke it at any time. Each administrator view is recorded in your security activity. The latest 100 conversations are listed.' : 'Mặc định quản trị viên không được đọc hội thoại. Bạn có thể cho phép đọc riêng một hội thoại trong 24 giờ và thu hồi bất kỳ lúc nào. Mỗi lần quản trị viên xem được ghi trong hoạt động bảo mật. Hiển thị 100 hội thoại gần nhất.'}</p>
    {error && <p role="alert">{error}</p>}{!items.length && <p>{isEn ? 'No saved conversations.' : 'Chưa có hội thoại đã lưu.'}</p>}
    <ul className="settings-record-list">{items.map(item => { const granted = item.expiresAt && new Date(item.expiresAt) > new Date(); return <li key={item.id}><strong>{item.title}</strong><p>{granted ? (isEn ? 'Access expires: ' : 'Quyền đọc hết hạn: ') + new Date(item.expiresAt).toLocaleString(isEn ? 'en-US' : 'vi-VN') : isEn ? 'Private' : 'Riêng tư'}</p><button disabled={busy} onClick={() => change(item, !granted)}>{granted ? isEn ? 'Revoke access' : 'Thu hồi quyền đọc' : isEn ? 'Allow support for 24 hours' : 'Cho phép hỗ trợ trong 24 giờ'}</button></li> })}</ul>
  </div>
}
