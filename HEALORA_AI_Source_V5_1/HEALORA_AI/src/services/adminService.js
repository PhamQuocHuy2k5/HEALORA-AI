import { apiUrl } from './api'

// Share the application's cookie session across local development origins.
// A failed request is never converted into an empty, apparently valid dataset.
export async function adminFetch(path, options = {}) {
  const response = await fetch(apiUrl(path), { ...options, credentials: 'include', cache: 'no-store' })
  if (!response.ok) {
    throw new Error(response.status === 401 || response.status === 403
      ? 'Phiên đăng nhập không có quyền quản trị. Vui lòng đăng nhập lại.'
      : 'Không thể tải hoặc cập nhật dữ liệu quản trị. Vui lòng thử lại.')
  }
  return response
}

export function formatRevenue(items = []) {
  if (!items.length) return 'Chưa có giao dịch thành công'
  return items.map(item => item.currency === 'UNKNOWN'
    ? `${item.count} giao dịch chưa xác định tiền tệ`
    : `${Number(item.amount).toLocaleString('vi-VN')} ${item.currency}`).join(' · ')
}
