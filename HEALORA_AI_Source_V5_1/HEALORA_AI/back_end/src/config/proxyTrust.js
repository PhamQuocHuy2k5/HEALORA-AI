/**
 * Client IP is security-sensitive: guest quotas and authentication rate limits
 * depend on Express req.ip. Never trust arbitrary private-network proxies.
 * Only opt in when a known loopback reverse proxy is deployed on the same host.
 */
export function getTrustProxySetting(value = process.env.TRUST_LOOPBACK_PROXY) {
  if (value === undefined || value === '' || value === 'false') return false
  if (value === 'true') return 'loopback'
  throw new Error('TRUST_LOOPBACK_PROXY must be "true" or "false"')
}
