// Keep project reference packages and private server/runtime files out of the
// Vite development and preview HTTP surfaces. Only selected public assets ship.
const privateSegments = new Set(['HEALORA_AI_Brand_V64_Approved', 'HEALORA_Visual_Redesign_Patch_V1',
  'back_end', 'backups', '.cache', '.git', '.agents', '.codex', '.aws'])

export function privateResourceGuard(req, res, next) {
  let pathname
  try { pathname = decodeURIComponent((req.url || '/').split('?')[0]).replace(/\\/g, '/') }
  catch { res.statusCode = 400; res.end('Invalid request'); return }
  if (pathname.split('/').some(segment => privateSegments.has(segment))) {
    res.statusCode = 403; res.setHeader('Content-Type', 'text/plain; charset=utf-8')
    res.end('Resource is not public.'); return
  }
  next()
}
export function protectProjectResources() {
  return { name: 'healora-private-resources',
    configureServer(server) { server.middlewares.use(privateResourceGuard) },
    configurePreviewServer(server) { server.middlewares.use(privateResourceGuard) },
    resolveId(id) {
      if (id.replace(/\\/g, '/').split('/').some(segment => privateSegments.has(segment))) {
        this.error('Reference packages and private project files cannot be bundled.')
      }
    },
  }
}
