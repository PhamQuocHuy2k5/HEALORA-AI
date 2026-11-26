// Undefined legacy fields remain compatible. Explicit restrictions always win.
export const accountEnabled = user => Boolean(user) && !['locked', 'disabled', 'deleted'].includes(user.status)
export const passwordLoginAllowed = (user, { allowUnverified = false } = {}) =>
  accountEnabled(user) && (user.emailVerified !== false || allowUnverified)
