import bcrypt from 'bcryptjs'
import { HttpError } from './httpError.js'

// Single source of truth for password hashing cost across signup,
// password change and password reset flows.
const BCRYPT_ROUNDS = 10

export async function hashPassword(plainPassword) {
  if (typeof plainPassword !== 'string' || plainPassword.length < 6 || Buffer.byteLength(plainPassword, 'utf8') > 72) {
    throw new HttpError(400, 'Mật khẩu cần ít nhất 6 ký tự và không vượt quá 72 byte UTF-8.')
  }
  const salt = await bcrypt.genSalt(BCRYPT_ROUNDS)
  return bcrypt.hash(plainPassword, salt)
}

export async function verifyPassword(plainPassword, passwordHash) {
  if (typeof plainPassword !== 'string' || Buffer.byteLength(plainPassword, 'utf8') > 72 || typeof passwordHash !== 'string') return false
  return bcrypt.compare(plainPassword ?? '', passwordHash ?? '')
}

export function validateNewPassword(value) {
  if (typeof value !== 'string' || value.length < 12 || Buffer.byteLength(value, 'utf8') > 72 ||
      /^(password|123456|qwerty|letmein)/i.test(value) || /^(.)\1+$/u.test(value)) {
    throw new HttpError(400, 'Mật khẩu mới cần ít nhất 12 ký tự, không quá 72 byte UTF-8 và không dùng chuỗi phổ biến.')
  }
}
