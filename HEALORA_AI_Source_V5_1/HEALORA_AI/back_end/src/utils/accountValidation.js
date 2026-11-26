import { HttpError } from './httpError.js'

export const USERNAME_RE = /^[A-Za-z0-9][A-Za-z0-9_.-]{2,31}$/
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function normalizeUsername(value) {
  if (typeof value !== 'string' || !USERNAME_RE.test(value.trim())) {
    throw new HttpError(400, 'Username cần 3–32 ký tự: chữ cái ASCII, số, dấu chấm, gạch dưới hoặc gạch ngang.')
  }
  const username = value.trim()
  return { username, usernameKey: username.toLowerCase() }
}

export function normalizeEmail(value) {
  if (typeof value !== 'string' || value.length > 254 || !EMAIL_RE.test(value.trim())) {
    throw new HttpError(400, 'Email không hợp lệ.')
  }
  return value.trim().toLowerCase()
}
