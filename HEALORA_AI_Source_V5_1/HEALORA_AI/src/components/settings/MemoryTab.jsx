import { useEffect, useState } from 'react'
import { apiRequest } from '../../services/api'
import { downloadSensitiveData } from '../../services/sensitiveDownload'
const categories = [
  ['allergy', 'Dị ứng thuốc', 'Drug allergies', 'autoRememberAllergies'],
  ['food_allergy', 'Dị ứng thực phẩm', 'Food allergies', 'autoRememberFoodAllergies'],
  ['chronic_condition', 'Bệnh nền do bạn cung cấp', 'User-reported conditions', 'autoRememberChronic'],
  ['medication', 'Thuốc đang sử dụng', 'Current medication', 'autoRememberMedications'],
  ['health_history', 'Tiền sử sức khỏe', 'Health history', 'autoRememberHistory'],
  ['past_episode', 'Triệu chứng ngắn hạn', 'Short-term symptoms', 'autoRememberEpisodes'],
  ['other', 'Thông tin khác', 'Other information', 'autoRememberOther'],
]
const initial = { memoryEnabled: false, autoExtractionEnabled: false, ...Object.fromEntries(categories.map(row => [row[3], false])) }
export default function MemoryTab({ isEn, showToast, onDirtyChange }) {
  const [settings, setSettings] = useState(initial), [consent, setConsent] = useState(false)
  const [memories, setMemories] = useState([]), [loading, setLoading] = useState(true), [busy, setBusy] = useState(false)
  const [error, setError] = useState(''), [status, setStatus] = useState(''), [dirty, setDirty] = useState(false)
  const [category, setCategory] = useState('allergy'), [draft, setDraft] = useState(''), [confirmed, setConfirmed] = useState(false)
  const [search, setSearch] = useState(''), [filter, setFilter] = useState(''), [editing, setEditing] = useState(null), [editText, setEditText] = useState('')
  const lang = isEn ? 'en' : 'vi'
  useEffect(() => { onDirtyChange?.(dirty || Boolean(draft) || Boolean(editing)); return () => onDirtyChange?.(false) }, [dirty, draft, editing, onDirtyChange])
  async function load() {
    setLoading(true); setError('')
    try { const [a,b] = await Promise.all([apiRequest('/api/memories'), apiRequest('/api/memories/settings')])
      setMemories(a.memories); setSettings({ ...initial, ...b.settings }); setConsent(b.settings.consentVersion === 'v65'); setDirty(false)
    } catch (e) { setError(e.message) } finally { setLoading(false) }
  }
  useEffect(() => { load() }, [])
  async function run(operation, message) {
    setBusy(true); setError(''); setStatus('')
    try { if (await operation() === false) return; setStatus(message); showToast?.(message) } catch(e) { setError(e.message) } finally { setBusy(false) }
  }
  function change(key, value) { setSettings(prev => ({ ...prev, [key]: value, ...(key === 'memoryEnabled' && !value ? { autoExtractionEnabled: false } : {}) })); setDirty(true) }
  async function saveSettings(e) {
    e.preventDefault()
    await run(async () => { const patch = Object.fromEntries(Object.keys(initial).map(key => [key, settings[key] === true]))
      const result = await apiRequest('/api/memories/settings', { method: 'PATCH', body: JSON.stringify({ ...patch, consent }) })
      setSettings(result.settings); setDirty(false)
    }, isEn ? 'Memory preferences saved.' : 'Đã lưu cài đặt trí nhớ.')
  }
  async function add(e) {
    e.preventDefault()
    await run(async () => { const result = await apiRequest('/api/memories', { method: 'POST', body: JSON.stringify({ content: draft, category, subject: 'self', confirmedByUser: confirmed }) })
      setMemories(prev => [result.memory, ...prev]); setDraft(''); setConfirmed(false)
    }, isEn ? 'Your report was saved.' : 'Đã lưu thông tin bạn xác nhận.')
  }
  async function update(item, patch) {
    await run(async () => { const result = await apiRequest('/api/memories/' + encodeURIComponent(item.id), { method: 'PATCH', body: JSON.stringify(patch) })
      setMemories(prev => prev.map(memory => memory.id === item.id ? result.memory : memory)); setEditing(null)
    }, isEn ? 'Memory updated.' : 'Đã cập nhật trí nhớ.')
  }
  async function remove(item) {
    if (!window.confirm(isEn ? 'Delete this memory entry or reject this proposal?' : 'Xóa mục trí nhớ hoặc từ chối đề xuất này?')) return
    await run(async () => { await apiRequest('/api/memories/' + encodeURIComponent(item.id), { method: 'DELETE' }); setMemories(prev => prev.filter(memory => memory.id !== item.id)) }, isEn ? 'Entry deleted.' : 'Đã xóa mục.')
  }
  async function clear() {
    if (window.prompt(isEn ? 'Type DELETE_MEMORIES to permanently clear your memory and disable personalization:' : 'Nhập DELETE_MEMORIES để xóa toàn bộ trí nhớ và tắt cá nhân hóa:') !== 'DELETE_MEMORIES') return
    await run(async () => { await apiRequest('/api/memories', { method: 'DELETE', body: JSON.stringify({ confirmation: 'DELETE_MEMORIES' }) }); await load() }, isEn ? 'Personal memory cleared.' : 'Đã xóa toàn bộ trí nhớ.')
  }
  const visible = memories.filter(item => (!filter || item.category === filter) && item.content.toLowerCase().includes(search.toLowerCase()))
  return <section className="memory-center" aria-busy={busy || loading}>
    <h2>{isEn ? 'Intelligent Health Memory' : 'Trí nhớ sức khỏe thông minh'}</h2>
    <p className="settings-modal__hint">{isEn ? 'Your own reports personalize reference information. This is not a verified medical record. Automatic proposals are never treated as confirmed until you approve them.' : 'Thông tin do chính bạn cung cấp giúp cá nhân hóa thông tin tham khảo. Đây không phải hồ sơ y tế đã được xác minh. Đề xuất tự động luôn chờ bạn xác nhận.'}</p>
    {error && <div role="alert" className="settings-alert">{error}<button type="button" onClick={load}>{isEn ? 'Reload' : 'Tải lại'}</button></div>}
    {status && <p role="status">{status}</p>}
    {loading ? <p role="status">{isEn ? 'Loading personal memory…' : 'Đang tải trí nhớ cá nhân…'}</p> : <>
      <form onSubmit={saveSettings} className="settings-section-box">
        <h3>{isEn ? 'Consent & scope' : 'Sự đồng ý và phạm vi'}</h3>
        <label className="setting-check"><input type="checkbox" checked={consent} onChange={e => { setConsent(e.target.checked); setDirty(true); if (!e.target.checked) change('memoryEnabled', false) }} />{isEn ? 'I consent to using my selected personal memory for personalization.' : 'Tôi đồng ý sử dụng trí nhớ cá nhân thuộc các danh mục đã chọn để cá nhân hóa.'}</label>
        <label className="setting-check"><input type="checkbox" checked={settings.memoryEnabled} disabled={!consent || busy} onChange={e => change('memoryEnabled', e.target.checked)} />{isEn ? 'Use confirmed personal memory' : 'Sử dụng trí nhớ đã được tôi xác nhận'}</label>
        <label className="setting-check"><input type="checkbox" checked={settings.autoExtractionEnabled} disabled={!settings.memoryEnabled || busy} onChange={e => change('autoExtractionEnabled', e.target.checked)} />{isEn ? 'Propose exact statements from my messages for review (optional)' : 'Đề xuất lưu câu do chính tôi cung cấp để tôi xét duyệt (tùy chọn)'}</label>
        <p className="settings-modal__hint">{isEn ? 'When disabled, extraction and personalization stop. Saved entries remain available to review, edit or delete. Proposals expire after seven days. No family or third-party health profile is collected.' : 'Khi tắt, hệ thống dừng trích xuất và cá nhân hóa. Bạn vẫn có thể xem, sửa, xóa dữ liệu đã lưu. Đề xuất hết hạn sau bảy ngày. Không thu thập hồ sơ sức khỏe của người thân hoặc người khác.'}</p>
        <div className="memory-category-options">{categories.map(([id,vi,en,key]) => <label className="setting-check" key={id}><input type="checkbox" checked={settings[key] === true} onChange={e => change(key, e.target.checked)} />{isEn ? en : vi}</label>)}</div>
        <button className="btn btn--primary" disabled={busy || !dirty}>{isEn ? 'Save memory preferences' : 'Lưu cài đặt trí nhớ'}</button>
        {dirty && <span className="unsaved-note">{isEn ? 'Unsaved changes' : 'Thay đổi chưa lưu'}</span>}
      </form>
      <form onSubmit={add} className="settings-section-box">
        <h3>{isEn ? 'Add your own information' : 'Thêm thông tin của chính bạn'}</h3>
        <label className="settings-field"><span>{isEn ? 'Category' : 'Danh mục'}</span><select value={category} onChange={e => setCategory(e.target.value)}>{categories.map(([id,vi,en]) => <option key={id} value={id}>{isEn ? en : vi}</option>)}</select></label>
        <label className="settings-field"><span>{isEn ? 'Your report' : 'Nội dung bạn cung cấp'}</span><textarea maxLength={1000} required value={draft} onChange={e => setDraft(e.target.value)} rows={3} /></label>
        <label className="setting-check"><input type="checkbox" checked={confirmed} required onChange={e => setConfirmed(e.target.checked)} />{isEn ? 'This is information about me and I want to save it. My confirmation is not clinical verification.' : 'Đây là thông tin về tôi và tôi muốn lưu lại. Xác nhận của tôi không phải kiểm định y khoa.'}</label>
        <button className="btn btn--primary" disabled={busy || !confirmed || !draft.trim()}>{isEn ? 'Save my report' : 'Lưu thông tin của tôi'}</button>
      </form>
      <div className="memory-list-toolbar"><label className="settings-field"><span>{isEn ? 'Search' : 'Tìm kiếm'}</span><input value={search} onChange={e => setSearch(e.target.value)} /></label><label className="settings-field"><span>{isEn ? 'Filter category' : 'Lọc danh mục'}</span><select value={filter} onChange={e => setFilter(e.target.value)}><option value="">{isEn ? 'All categories' : 'Tất cả danh mục'}</option>{categories.map(([id,vi,en]) => <option key={id} value={id}>{isEn ? en : vi}</option>)}</select></label></div>
      {!error && visible.length === 0 && <p>{isEn ? 'No matching saved memory.' : 'Chưa có trí nhớ đã lưu phù hợp.'}</p>}
      {visible.map(item => <article className="settings-section-box memory-entry" key={item.id}>
        <div className="memory-entry__meta"><strong>{categories.find(row => row[0] === item.category)?.[isEn ? 2 : 1] || item.category}</strong><span>{item.confirmationStatus === 'user_confirmed' ? (isEn ? 'User confirmed' : 'Người dùng xác nhận') : (isEn ? 'Needs your confirmation' : 'Chờ bạn xác nhận')}</span><span>{item.source === 'manual' ? (isEn ? 'Manual' : 'Thủ công') : (isEn ? 'Conversation proposal' : 'Đề xuất từ hội thoại')}</span></div>
        {editing === item.id ? <label className="settings-field"><span>{isEn ? 'Edit your report' : 'Sửa thông tin của bạn'}</span><textarea value={editText} maxLength={1000} onChange={e => setEditText(e.target.value)} /></label> : <p>{item.content}</p>}
        <small>{isEn ? 'Updated' : 'Cập nhật'}: {new Date(item.updatedAt || item.createdAt).toLocaleString(lang)}{item.expiresAt ? ' · ' + (isEn ? 'Expires' : 'Hết hạn') + ': ' + new Date(item.expiresAt).toLocaleDateString(lang) : ''}</small>
        {item.relatedMemoryIds?.length > 0 && <p className="settings-modal__hint">{isEn ? 'Existing entries in this category need comparison. Nothing will be replaced automatically.' : 'Có mục cùng danh mục cần bạn đối chiếu. Hệ thống không tự thay thế nội dung đã lưu.'}</p>}
        <div className="memory-entry__actions">
          {editing === item.id ? <><button className="btn btn--primary" disabled={busy || !editText.trim()} onClick={() => update(item, { content: editText, confirmedByUser: true })}>{isEn ? 'Save & confirm my edit' : 'Lưu và xác nhận chỉnh sửa'}</button><button onClick={() => setEditing(null)}>{isEn ? 'Cancel' : 'Hủy'}</button></> : <button onClick={() => { setEditing(item.id); setEditText(item.content) }}>{isEn ? 'Edit' : 'Sửa'}</button>}
          {item.confirmationStatus !== 'user_confirmed' && item.subject === 'self' && <button disabled={busy} onClick={() => update(item, { confirmedByUser: true })}>{isEn ? 'Confirm my statement' : 'Xác nhận nội dung của tôi'}</button>}
          <button disabled={busy} onClick={() => update(item, { isLocked: !item.isLocked })}>{item.isLocked ? (isEn ? 'Unlock AI protection' : 'Mở khóa bảo vệ khỏi AI') : (isEn ? 'Lock against AI updates' : 'Khóa cập nhật từ AI')}</button>
          <button disabled={busy} onClick={() => remove(item)}>{item.confirmationStatus === 'user_confirmed' ? (isEn ? 'Delete' : 'Xóa') : (isEn ? 'Reject / delete' : 'Từ chối / xóa')}</button>
        </div>
      </article>)}
      <div className="memory-entry__actions"><button disabled={busy} onClick={() => run(() => downloadSensitiveData('/api/memories/export?format=json', 'HEALORA_AI_Health_Memory.json', lang), isEn ? 'Export request completed.' : 'Đã xử lý yêu cầu xuất dữ liệu.')}>{isEn ? 'Export memory (JSON)' : 'Xuất trí nhớ (JSON)'}</button><button disabled={busy} onClick={() => run(() => downloadSensitiveData('/api/memories/export', 'HEALORA_AI_Health_Memory.txt', lang), isEn ? 'Export request completed.' : 'Đã xử lý yêu cầu xuất dữ liệu.')}>{isEn ? 'Export memory (TXT)' : 'Xuất trí nhớ (TXT)'}</button><button disabled={busy || !memories.length} onClick={clear}>{isEn ? 'Clear all memory' : 'Xóa toàn bộ trí nhớ'}</button></div>
    </>}
  </section>
}

