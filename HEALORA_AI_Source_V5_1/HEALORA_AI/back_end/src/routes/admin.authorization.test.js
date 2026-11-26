import { describe, expect, it, vi } from 'vitest'
import express from 'express'
import request from 'supertest'
import adminRouter from './admin.routes.js'
import monitoringRouter from './monitoring.routes.js'
import { UserModel } from '../db/user.model.js'
import { signSessionToken } from '../utils/jwt.js'

const app = express()
app.use(express.json())
app.use('/api/admin', adminRouter)
app.use('/api/monitoring', monitoringRouter)
const endpoints = adminRouter.stack.filter(layer => layer.route).flatMap(layer =>
  Object.keys(layer.route.methods).map(method => [method, '/api/admin' + layer.route.path.replace(/:[A-Za-z]+/g, 'test-id')]))
endpoints.push(['get', '/api/monitoring/metrics'], ['get', '/api/monitoring/errors'])

describe('all administration endpoints enforce backend roles', () => {
  it('discovers the real registered routes rather than testing a copied access check', () => expect(endpoints.length).toBeGreaterThan(10))
  for (const [method, path] of endpoints) {
    it(`${method.toUpperCase()} ${path}: anonymous 401 and ordinary user 403`, async () => {
      const spy = vi.spyOn(UserModel, 'findOne').mockReturnValue({ lean: async () => ({ id: 'ordinary', role: 'user' }) })
      try {
        expect((await request(app)[method](path).send({})).status).toBe(401)
        const { token } = signSessionToken('ordinary')
        expect((await request(app)[method](path).set('Authorization', `Bearer ${token}`).send({ role: 'admin' })).status).toBe(403)
      } finally { spy.mockRestore() }
    })
  }
})
