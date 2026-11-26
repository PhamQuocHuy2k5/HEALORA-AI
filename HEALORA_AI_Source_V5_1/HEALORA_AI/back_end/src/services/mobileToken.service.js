import { MobileRefreshTokenModel } from '../db/mobile_refresh_token.model.js'
import {
  signMobileAccessToken,
  signMobileRefreshToken,
  verifyMobileRefreshToken,
  verifySessionToken,
} from '../utils/jwt.js'
import { storeSession } from './auth/authCache.js'
import { UserModel } from '../db/user.model.js'
import { HttpError } from '../utils/httpError.js'
import { accountEnabled } from './auth/accountState.js'

export async function issueMobileTokens(userId, expectedVersion, { authenticatedAt = new Date() } = {}) {
  const user = await UserModel.findOne({ id: userId }).lean()
  if (!accountEnabled(user) || (expectedVersion !== undefined && expectedVersion !== (user.authVersion ?? 0))) throw new HttpError(401, 'Phiên đăng nhập đã hết hiệu lực.')
  const version = user.authVersion ?? 0
  const refresh = signMobileRefreshToken(userId, version)
  await MobileRefreshTokenModel.create({
    tokenId: refresh.tokenId,
    userId,
    expiresAt: refresh.expiresAt,
    authenticatedAt,
  })
  const accessToken = signMobileAccessToken(userId, version)
  const payload = verifySessionToken(accessToken)
  await storeSession(payload.jti, { userId, kind: 'mobile', authenticatedAt }, 15 * 60)
  return {
    accessToken,
    refreshToken: refresh.token,
    accessTokenExpiresIn: 15 * 60,
    refreshTokenExpiresIn: 30 * 24 * 60 * 60,
  }
}

export async function rotateMobileRefreshToken(refreshToken) {
  const payload = verifyMobileRefreshToken(refreshToken)
  if (!payload) return null

  const consumed = await MobileRefreshTokenModel.findOneAndUpdate(
    {
      tokenId: payload.tokenId,
      userId: payload.userId,
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    },
    { $set: { revokedAt: new Date() } },
    { new: true },
  ).lean()
  if (!consumed) return null

  return issueMobileTokens(payload.userId, payload.authVersion, { authenticatedAt: consumed.authenticatedAt || consumed.createdAt })
}

export async function revokeMobileRefreshToken(userId, refreshToken) {
  const payload = verifyMobileRefreshToken(refreshToken)
  if (!payload || payload.userId !== userId) return false

  const result = await MobileRefreshTokenModel.updateOne(
    { tokenId: payload.tokenId, userId, revokedAt: null },
    { $set: { revokedAt: new Date() } },
  )
  return result.modifiedCount === 1
}
