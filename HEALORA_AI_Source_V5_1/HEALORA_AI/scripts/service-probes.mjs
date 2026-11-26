/** Dependency-free, bounded local connectivity probes. These never report app-level readiness. */
import net from 'node:net'

export function parseMongoTarget(uri) {
  try {
    const u = new URL(uri)
    if (u.protocol !== 'mongodb:') return { ok: false, reason: 'unsupported_scheme' }
    // A TCP probe cannot validate SRV discovery or MongoDB authentication.
    if (!u.hostname || !u.port && u.hostname.includes(',')) return { ok: false, reason: 'multiple_hosts' }
    return { ok: true, host: u.hostname, port: Number(u.port || 27017) }
  } catch { return { ok: false, reason: 'invalid_uri' } }
}

export function isLocalHost(host) {
  return ['127.0.0.1', 'localhost', '::1', '[::1]'].includes(host?.toLowerCase())
}

export async function probeLocalTcp(host, port, { timeoutMs = 1500, connector } = {}) {
  if (!isLocalHost(host) || !Number.isInteger(port) || port < 1 || port > 65535) return { ok: false, reason: 'non_local_or_invalid_target' }
  if (connector) return connector(host, port, timeoutMs)
  return new Promise(resolve => {
    const socket = net.createConnection({ host, port })
    let completed = false
    const finish = result => {
      if (completed) return
      completed = true
      socket.destroy()
      resolve(result)
    }
    socket.setTimeout(timeoutMs)
    socket.once('connect', () => finish({ ok: true, level: 'tcp_only' }))
    socket.once('timeout', () => finish({ ok: false, reason: 'timeout' }))
    socket.once('error', () => finish({ ok: false, reason: 'unreachable' }))
  })
}

export async function probeLocalBackend(baseUrl, { fetchImpl = fetch } = {}) {
  try {
    const url = new URL('/api/monitoring/ready', baseUrl)
    if (url.protocol !== 'http:' || !isLocalHost(url.hostname)) return { ok: false, reason: 'non_local_target' }
    const response = await fetchImpl(url, { signal: AbortSignal.timeout(2500) })
    if (!response.ok) return { ok: false, reason: response.status === 503 ? 'dependencies_unavailable' : 'backend_http_error' }
    const data = await response.json()
    return { ok: data.status === 'ready', reason: data.status === 'ready' ? undefined : 'not_ready' }
  } catch { return { ok: false, reason: 'unreachable' } }
}
