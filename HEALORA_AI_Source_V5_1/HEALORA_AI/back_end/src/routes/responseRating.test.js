import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import express from 'express'
import request from 'supertest'
import router from './feedback.routes.js'
import { UserModel } from '../db/user.model.js'
import { ConversationModel } from '../db/conversation.model.js'
import { FeedbackModel } from '../db/feedback.model.js'
import { signSessionToken } from '../utils/jwt.js'

const app = express()
app.use(express.json())
app.use('/api/feedback', router)
app.use((error, _req, res, _next) => res.status(error.status || 500).json({ error: error.message }))
let token, lookup, save
beforeEach(() => {
  vi.spyOn(UserModel, 'findOne').mockReturnValue({ lean: async () => ({ id: 'rating-owner', role: 'user' }) })
  lookup = vi.spyOn(ConversationModel, 'findOne').mockReturnValue({ select: () => ({ lean: async () => ({ id: 'c1' }) }) })
  save = vi.spyOn(FeedbackModel, 'findOneAndUpdate').mockReturnValue({ lean: async () => ({ responseRating: 'helpful' }) })
  token = `Bearer ${signSessionToken('rating-owner').token}`
})
afterEach(() => vi.restoreAllMocks())
const payload = { conversationId: 'c1', messageId: 'a1', rating: 'helpful' }
describe('response rating API ownership and validation', () => {
  it('keeps internal admin notes and client metadata out of user feedback history', async () => {
    vi.spyOn(FeedbackModel, 'find').mockReturnValue({ sort: () => ({ skip: () => ({ limit: () => ({ lean: async () => [
      { id: 'f1', content: 'Rating', adminReply: 'Thanks', adminNotes: 'private', metadata: { ipHash: 'private' }, userEmail: 'private@example.invalid' },
    ] }) }) }) })
    vi.spyOn(FeedbackModel, 'countDocuments').mockResolvedValue(1)
    const response = await request(app).get('/api/feedback/me').set('Authorization', token)
    expect(response.status).toBe(200)
    expect(response.body.feedbacks[0].adminReply).toBe('Thanks')
    for (const field of ['metadata', 'adminNotes', 'userEmail']) expect(response.body.feedbacks[0]).not.toHaveProperty(field)
  })
  it('requires authentication', async () => expect((await request(app).post('/api/feedback/response').send(payload)).status).toBe(401))
  it.each([{ rating: 'admin' }, { messageId: { $ne: null } }, { conversationId: '' }])('rejects malformed input %j', async patch => {
    expect((await request(app).post('/api/feedback/response').set('Authorization', token).send({ ...payload, ...patch })).status).toBe(400)
    expect(save).not.toHaveBeenCalled()
  })
  it('does not accept a vote for another user or a user-authored message', async () => {
    lookup.mockReturnValue({ select: () => ({ lean: async () => null }) })
    expect((await request(app).post('/api/feedback/response').set('Authorization', token).send(payload)).status).toBe(404)
    expect(save).not.toHaveBeenCalled()
    expect(lookup).toHaveBeenCalledWith(expect.objectContaining({ userId: 'rating-owner', messages: { $elemMatch: { id: 'a1', role: 'assistant' } } }))
  })
  it('uses session ownership and persists the actual rating without accepting a supplied role', async () => {
    const response = await request(app).post('/api/feedback/response').set('Authorization', token).send({ ...payload, userId: 'admin', role: 'admin' })
    expect(response.status).toBe(200)
    expect(response.body.rating).toBe('helpful')
    expect(save.mock.calls[0][0]).toEqual({ userId: 'rating-owner', conversationId: 'c1', messageId: 'a1' })
  })
})
