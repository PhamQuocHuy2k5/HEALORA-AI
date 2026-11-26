import { apiUrl } from './api'
export async function downloadSensitiveData(path, filename, lang = 'vi') {
  if (!window.confirm(lang === 'en' ? 'This file contains sensitive personal information. Save it only on a trusted device. Continue?' : 'Tệp chứa thông tin cá nhân nhạy cảm. Chỉ lưu trên thiết bị bạn tin cậy. Tiếp tục?')) return false
  const response = await fetch(apiUrl(path), { credentials: 'include', cache: 'no-store' })
  if (!response.ok) {
    const data = await response.json().catch(() => ({}))
    throw new Error(data.error || (lang === 'en' ? 'Export unavailable.' : 'Chưa xuất được dữ liệu.'))
  }
  const url = URL.createObjectURL(await response.blob()), anchor = document.createElement('a')
  anchor.href = url; anchor.download = filename; document.body.appendChild(anchor); anchor.click(); anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  return true
}
