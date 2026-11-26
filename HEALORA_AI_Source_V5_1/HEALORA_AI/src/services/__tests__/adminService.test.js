import { afterEach, describe, expect, it, vi } from 'vitest'
import { adminFetch, formatRevenue } from '../adminService.js'

afterEach(() => vi.unstubAllGlobals())
describe('administration data presentation', () => {
  it('sends the real cookie session and prevents cached admin data', async () => {
    const response = { ok: true }
    const fetch = vi.fn(async () => response)
    vi.stubGlobal('fetch', fetch)
    expect(await adminFetch('/api/admin/users')).toBe(response)
    expect(fetch).toHaveBeenCalledWith(expect.stringContaining('/api/admin/users'), expect.objectContaining({ credentials: 'include', cache: 'no-store' }))
  })
  it.each([401, 403, 500])('surfaces HTTP %s as failure instead of empty data', async status => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status })))
    await expect(adminFetch('/api/admin/stats/overview')).rejects.toThrow()
  })
  it('keeps currencies separate and labels unclassified historical payments', () => {
    const text = formatRevenue([{ currency: 'USD', amount: 3.99, count: 1 }, { currency: 'VND', amount: 99000, count: 1 }, { currency: 'UNKNOWN', amount: 1, count: 2 }])
    expect(text).toContain('USD')
    expect(text).toContain('VND')
    expect(text).toContain('2 giao dịch chưa xác định tiền tệ')
    expect(formatRevenue()).toContain('Chưa có')
  })
})
