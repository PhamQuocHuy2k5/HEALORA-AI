import { describe, expect, it } from 'vitest'
import express from 'express'
import request from 'supertest'
import cors from 'cors'
import { getClientOriginAllowlist, requestSecurity } from './requestSecurity.js'

function app() {
  const app = express()
  app.use(requestSecurity('http://localhost:5173'))
  app.use((_req, res) => res.json({ ok: true }))
  return app
}
describe('browser write security', () => {
  it('allows only the explicit localhost and loopback aliases in development', async () => {
    const origins = getClientOriginAllowlist('http://127.0.0.1:5173', { development: true })
    const app = express()
    app.use(cors({ origin: origins, credentials: true }))
    app.use(requestSecurity(origins))
    app.use((_req, res) => res.json({ ok: true }))
    expect(origins).toEqual(['http://127.0.0.1:5173', 'http://localhost:5173'])
    const localhostResponse = await request(app).post('/api/chat').set('Origin', 'http://localhost:5173').send({})
    expect(localhostResponse.status).toBe(200)
    expect(localhostResponse.headers['access-control-allow-origin']).toBe('http://localhost:5173')
    expect((await request(app).post('/api/chat').set('Origin', 'http://localhost:5174').send({})).status).toBe(403)
    expect((await request(app).post('/api/chat').set('Origin', 'https://attacker.example').send({})).status).toBe(403)
  })

  it('keeps production restricted to the configured origin', async () => {
    const origins = getClientOriginAllowlist('http://127.0.0.1:5173', { development: false })
    expect(origins).toEqual(['http://127.0.0.1:5173'])
    const app = express()
    app.use(requestSecurity(origins))
    app.use((_req, res) => res.json({ ok: true }))
    expect((await request(app).post('/api/chat').set('Origin', 'http://localhost:5173').send({})).status).toBe(403)
  })

  it('blocks cross-origin login CSRF even with valid JSON', async () => {
    expect((await request(app()).post('/api/auth/signin').set('Origin', 'https://attacker.example').send({})).status).toBe(403)
  })
  it('rejects simple text/plain write bodies before parsing', async () => {
    expect((await request(app()).post('/api/auth/signin').type('text/plain').send('{"email":"x"}')).status).toBe(415)
  })
  it('accepts JSON requests from the configured UI and from CLI without Origin', async () => {
    expect((await request(app()).post('/api/auth/signin').set('Origin', 'http://localhost:5173').send({})).status).toBe(200)
    expect((await request(app()).post('/api/auth/signin').send({})).status).toBe(200)
  })
  it('keeps the signed PayPal webhook eligible for its own raw parser', async () => {
    expect((await request(app()).post('/api/payments/paypal/webhook').type('text/plain').send('raw')).status).toBe(200)
  })
  it('allows an empty-body session revocation request', async () => {
    expect((await request(app()).delete('/api/auth/sessions/fixture')).status).toBe(200)
  })
})
