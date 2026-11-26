import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import express from 'express'
import request from 'supertest'
import router from './admin.routes.js'
import { UserModel } from '../db/user.model.js'
import { ConversationModel } from '../db/conversation.model.js'
import { SystemLogModel } from '../db/systemLog.model.js'
import { PaymentModel } from '../db/payment.model.js'
import { signSessionToken } from '../utils/jwt.js'

const app = express()
app.use('/api/admin', router)
let authorization
beforeEach(() => {
  vi.spyOn(UserModel, 'findOne').mockReturnValue({ lean: async () => ({ id: 'admin-data-test', role: 'admin' }) })
  authorization = `Bearer ${signSessionToken('admin-data-test').token}`
})
afterEach(() => vi.restoreAllMocks())

describe('dashboard data semantics (mocked database unit tests)', () => {
  it('separates request/conversation counts and returns only recorded currency groups and symptom tags', async () => {
    vi.spyOn(SystemLogModel, 'countDocuments').mockResolvedValue(9)
    vi.spyOn(SystemLogModel, 'aggregate').mockResolvedValue([{ avgTime: 0 }])
    vi.spyOn(ConversationModel, 'countDocuments').mockResolvedValue(2)
    vi.spyOn(ConversationModel, 'distinct').mockResolvedValue(['u1'])
    const aggregation = vi.spyOn(ConversationModel, 'aggregate').mockResolvedValue([])
    const proseLookup = vi.spyOn(ConversationModel, 'find')
    vi.spyOn(PaymentModel, 'aggregate').mockResolvedValue([{ _id: 'USD', total: 3.99, count: 1 }, { _id: 'UNKNOWN', total: 1, count: 1 }])
    vi.spyOn(UserModel, 'countDocuments').mockResolvedValue(0)
    const response = await request(app).get('/api/admin/stats/overview').set('Authorization', authorization)
    expect(response.status).toBe(200)
    expect(response.body.overview).toMatchObject({ chatCounts: { month: 2 }, requestCounts: { month: 9 }, avgResponseTimeMs: 0, topSymptoms: [], revenueByCurrency: [{ currency: 'USD', amount: 3.99, count: 1 }, { currency: 'UNKNOWN', amount: 1, count: 1 }] })
    expect(proseLookup).not.toHaveBeenCalled()
    expect(aggregation.mock.calls[0][0][0]).toEqual({ $match: { createdAt: { $gte: expect.any(Date) } } })
  })
  it('returns an empty cost series when no performance records exist', async () => {
    vi.spyOn(SystemLogModel, 'find').mockReturnValue({ sort: () => ({ limit: () => ({ lean: async () => [] }) }) })
    vi.spyOn(SystemLogModel, 'aggregate').mockResolvedValue([])
    const response = await request(app).get('/api/admin/ops/logs').set('Authorization', authorization)
    expect(response.status).toBe(200)
    expect(response.body.ops.costs).toEqual([])
    expect(response.body.ops.errors).toEqual([])
  })
})
