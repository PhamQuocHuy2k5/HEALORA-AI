// A local requirement indicator, not an estimate of password entropy.
export function passwordStrength(password = '') {
  const bytes = new TextEncoder().encode(password).length
  const rules = [password.length >= 12 && bytes <= 72, /[a-z]/.test(password), /[A-Z]/.test(password), /[0-9]|[^a-zA-Z0-9]/.test(password)]
  return { score: rules.filter(Boolean).length, validLength: rules[0], max: rules.length }
}
