import { useState } from 'react'
import { apiRequest } from '../services/api'

export default function MessageActions({ content, conversationId, messageId, canRate, lang = 'vi' }) {
  const en = lang === 'en'
  const [copyStatus, setCopyStatus] = useState('')
  const [rating, setRating] = useState(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  async function copy() {
    try { await navigator.clipboard.writeText(content); setCopyStatus(en ? 'Copied' : 'Đã sao chép') }
    catch { setCopyStatus(en ? 'Copy unavailable. Select the answer text to copy.' : 'Chưa sao chép được. Bạn có thể chọn nội dung để sao chép.') }
  }
  async function rate(value) {
    if (!canRate) { window.dispatchEvent(new CustomEvent('open-auth-modal', { detail: 'signin' })); return }
    setSaving(true); setError('')
    try {
      const result = await apiRequest('/api/feedback/response', { method: 'POST', body: JSON.stringify({ conversationId, messageId, rating: value }) })
      setRating(result.rating)
    } catch { setError(en ? 'Rating was not saved. Please try again after history is synchronized.' : 'Chưa lưu được đánh giá. Vui lòng thử lại sau khi lịch sử được đồng bộ.') }
    finally { setSaving(false) }
  }
  return <div className="message-actions">
    <div className="message-actions__buttons"><button onClick={copy} title={en ? 'Copy answer' : 'Sao chép câu trả lời'}>{en ? 'Copy' : 'Sao chép'}</button>
      {conversationId && messageId && <><span className="message-actions__divider" aria-hidden="true" /><button onClick={() => rate('helpful')} disabled={saving} aria-pressed={rating === 'helpful'}>{en ? 'Helpful' : 'Hữu ích'}</button><button onClick={() => rate('not_helpful')} disabled={saving} aria-pressed={rating === 'not_helpful'}>{en ? 'Not helpful' : 'Chưa hữu ích'}</button></>}
    </div>
    {copyStatus && <span role="status">{copyStatus}</span>}
    {saving && <span role="status">{en ? 'Saving rating…' : 'Đang lưu đánh giá…'}</span>}
    {rating && !saving && <span role="status">{en ? 'Rating saved.' : 'Đã lưu đánh giá.'}</span>}
    {error && <span role="alert">{error}</span>}
  </div>
}
