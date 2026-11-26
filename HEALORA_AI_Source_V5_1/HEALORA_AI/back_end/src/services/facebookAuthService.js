import { createHmac } from 'node:crypto'
import { env } from '../config/env.js'
import { HttpError } from '../utils/httpError.js'

export function facebookConfigured() {
  return Boolean(env.facebookAppId && env.facebookAppSecret && /^v\d+\.\d+$/.test(env.facebookGraphVersion || ''))
}
export async function verifyFacebookCredential(token, { fetchImpl = fetch } = {}) {
  if (!facebookConfigured()) throw new HttpError(503, 'Đăng nhập Facebook chưa được cấu hình.')
  if (typeof token !== 'string' || !token || token.length > 4096) throw new HttpError(401, 'Không thể xác thực Facebook.')
  const base = `https://graph.facebook.com/${env.facebookGraphVersion}`
  async function request(endpoint, params, authToken) {
    const response = await fetchImpl(`${base}/${endpoint}?${new URLSearchParams(params)}`, {
      headers: { Authorization: `Bearer ${authToken}` }, signal: AbortSignal.timeout(8000),
    })
    if (!response.ok) throw new Error('Provider error')
    const body = await response.json()
    if (body.error) throw new Error('Provider error')
    return body
  }
  try {
    const { data } = await request('debug_token', { input_token: token }, `${env.facebookAppId}|${env.facebookAppSecret}`)
    const now = Date.now() / 1000
    if (data?.is_valid !== true || data.app_id !== env.facebookAppId || data.type !== 'USER' ||
        typeof data.user_id !== 'string' || !/^\d+$/.test(data.user_id) || !Number.isFinite(data.expires_at) || data.expires_at <= now ||
        (data.data_access_expires_at && data.data_access_expires_at <= now)) throw new Error('Invalid token')
    const proof = createHmac('sha256', env.facebookAppSecret).update(token).digest('hex')
    const profile = await request('me', { fields: 'id,name,email', appsecret_proof: proof }, token)
    if (profile.id !== data.user_id) throw new Error('Subject mismatch')
    return { subject: profile.id, name: typeof profile.name === 'string' ? profile.name.slice(0, 100) : 'Facebook user',
      email: typeof profile.email === 'string' ? profile.email : undefined, emailVerified: false, picture: null }
  } catch { throw new HttpError(401, 'Không thể xác thực Facebook. Vui lòng thử đăng nhập lại.') }
}
