// CORS controls reading responses, not whether the browser sends a write.
// Reject cross-origin writes before parsing bodies, including login CSRF.
export function getClientOriginAllowlist(clientOrigin, { development = false } = {}) {
  const configured = new URL(clientOrigin)
  const allowed = [configured.origin]
  if (development && configured.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(configured.hostname)) {
    const alias = new URL(configured.origin)
    alias.hostname = configured.hostname === 'localhost' ? '127.0.0.1' : 'localhost'
    allowed.push(alias.origin)
  }
  return [...new Set(allowed)]
}

export function requestSecurity(clientOrigins) {
  const origins = Array.isArray(clientOrigins) ? clientOrigins : [clientOrigins]
  const allowed = new Set(origins.map(origin => new URL(origin).origin))
  return (req, res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method) || req.path === '/api/payments/paypal/webhook') return next()
    if (req.headers.origin && !allowed.has(req.headers.origin)) return res.status(403).json({ error: 'Untrusted request origin.' })
    if (req.headers['sec-fetch-site'] === 'cross-site') return res.status(403).json({ error: 'Cross-site writes are not allowed.' })
    if ((Number(req.headers['content-length']) > 0 || req.headers['transfer-encoding']) && !req.is('application/json')) {
      return res.status(415).json({ error: 'Use application/json for API writes.' })
    }
    next()
  }
}
