import { OAuth2Client } from 'google-auth-library'
import { env } from '../config/env.js'
import { HttpError } from '../utils/httpError.js'

export async function verifyGoogleCredential(credential, expectedNonce) {
  if (!env.googleClientId) throw new HttpError(503, 'Đăng nhập Google chưa được cấu hình.')
  if (typeof credential !== 'string' || credential.length > 16000 || !expectedNonce) throw new HttpError(401, 'Không thể xác thực Google.')
  let payload
  try {
    const client = new OAuth2Client(env.googleClientId)
    const ticket = await client.verifyIdToken({ idToken: credential, audience: env.googleClientId })
    payload = ticket.getPayload()
  } catch { throw new HttpError(401, 'Không thể xác thực Google.') }
  if (!payload || !['accounts.google.com', 'https://accounts.google.com'].includes(payload.iss) ||
      payload.aud !== env.googleClientId || !Number.isFinite(payload.exp) || payload.exp * 1000 <= Date.now() ||
      typeof payload.sub !== 'string' || !payload.sub || payload.nonce !== expectedNonce ||
      payload.email_verified !== true || typeof payload.email !== 'string') throw new HttpError(401, 'Không thể xác thực Google.')
  // A verified third-party email on a Google account is not proof of current
  // mailbox ownership. Google sub still authenticates that provider identity.
  const authoritativeEmail = /@gmail\.com$/i.test(payload.email) || (typeof payload.hd === 'string' && payload.hd.length > 0)
  return { subject: payload.sub, email: payload.email, emailVerified: authoritativeEmail,
    name: typeof payload.name === 'string' ? payload.name.slice(0, 100) : 'Google user',
    picture: typeof payload.picture === 'string' && payload.picture.startsWith('https://') ? payload.picture : null }
}
