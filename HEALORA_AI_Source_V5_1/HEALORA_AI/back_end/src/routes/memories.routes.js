import { Router } from 'express'
import { requireAuth } from '../middleware/auth.js'
import { memoriesLimiter } from '../middleware/rateLimiters.js'
import { asyncHandler } from '../utils/asyncHandler.js'
import { HttpError } from '../utils/httpError.js'
import { UserMemoryModel } from '../db/user_memory.model.js'
import { UserMemorySettingsModel, getUserMemorySettings } from '../db/user_memory_settings.model.js'
import { logMemoryAudit } from '../db/memory_audit.model.js'
import { encryptText, decryptText, memoryFingerprint } from '../utils/memoryCrypto.js'
import { CATEGORY_SETTING } from '../services/memory/memoryExtractor.js'
import { MEDICAL_DISCLAIMERS } from '../utils/medicalSafety.js'
import { env } from '../config/env.js'

const router = Router()
router.use(requireAuth, memoriesLimiter)
const categories = ['allergy', 'food_allergy', 'chronic_condition', 'medication', 'health_history', 'past_episode', 'other', 'blood_type', 'pregnancy', 'lifestyle', 'display_preference']
const settingsKeys = ['memoryEnabled', 'autoExtractionEnabled', ...Object.values(CATEGORY_SETTING)]
const contentValue = value => {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > 1000) throw new HttpError(400, 'Memory content requires 1-1000 characters.')
  return value.trim()
}
function publicMemory(memory) {
  const text = decryptText(memory.content)
  if (text === null) return null
  const fields = ['id', 'category', 'source', 'createdAt', 'updatedAt', 'expiresAt', 'isLocked', 'subject', 'status', 'version', 'relatedMemoryIds']
  return { ...Object.fromEntries(fields.map(key => [key, memory[key]])), content: text,
    confirmationStatus: memory.confirmationStatus === 'user_confirmed' ||
      (!memory.confirmationStatus && memory.source === 'manual') ? 'user_confirmed' : 'pending' }
}
const visible = { $nin: ['deleted', 'ignored'] }
router.get('/', asyncHandler(async (req, res) => {
  const list = await UserMemoryModel.find({ userId: req.userId, status: visible }).sort({ createdAt: -1 }).limit(500).lean()
  res.json({ memories: list.map(publicMemory).filter(Boolean), limit: 500 })
}))
router.get('/settings', asyncHandler(async (req, res) => res.json({ settings: await getUserMemorySettings(req.userId) })))
router.patch('/settings', asyncHandler(async (req, res) => {
  const body = req.body || {}
  if (Object.keys(body).some(key => ![...settingsKeys, 'consent'].includes(key))) throw new HttpError(400, 'Invalid memory setting.')
  if (body.consent !== undefined && typeof body.consent !== 'boolean') throw new HttpError(400, 'Memory consent must be boolean.')
  const current = await getUserMemorySettings(req.userId), patch = {}
  for (const key of settingsKeys) if (body[key] !== undefined) {
    if (typeof body[key] !== 'boolean') throw new HttpError(400, 'Memory settings must be boolean.')
    patch[key] = body[key]
  }
  if ((patch.memoryEnabled || patch.autoExtractionEnabled) && current.consentVersion !== 'v65' && body.consent !== true) {
    throw new HttpError(400, 'Explicit consent is required before personal memory can be enabled.')
  }
  if (body.consent === true) { patch.consentVersion = 'v65'; patch.consentedAt = new Date() }
  if (body.consent === false) {
    // Revoking consent must persist, not merely disable controls in the UI.
    // Keep saved entries available for review/export, but stop their use and
    // remove the active consent record until the user explicitly opts in again.
    patch.memoryEnabled = false
    patch.autoExtractionEnabled = false
  }
  if (patch.memoryEnabled === false) patch.autoExtractionEnabled = false
  if (patch.autoExtractionEnabled && !(patch.memoryEnabled ?? current.memoryEnabled)) throw new HttpError(400, 'Enable personal memory before enabling proposals.')
  const update = { $set: patch }
  if (body.consent === false) update.$unset = { consentVersion: 1, consentedAt: 1 }
  const updated = await UserMemorySettingsModel.findOneAndUpdate({ userId: req.userId }, update, { new: true, runValidators: true }).lean()
  res.json({ settings: updated })
}))
router.get('/export', asyncHandler(async (req, res) => {
  const list = await UserMemoryModel.find({ userId: req.userId, status: visible }).sort({ createdAt: -1 }).limit(5000).lean()
  const memories = list.map(publicMemory).filter(Boolean)
  res.setHeader('Cache-Control', 'no-store')
  if (req.query.format === 'json') {
    res.setHeader('Content-Disposition', 'attachment; filename="HEALORA_AI_Health_Memory.json"')
    return res.json({ sensitiveData: true, userReportedOnly: true, exportedAt: new Date(), medicalDisclaimer: MEDICAL_DISCLAIMERS.vi, memories })
  }
  res.setHeader('Content-Type', 'text/plain; charset=utf-8')
  res.setHeader('Content-Disposition', 'attachment; filename="HEALORA_AI_Health_Memory.txt"')
  const text = ['HEALORA AI - USER-REPORTED PERSONAL MEMORY', 'SENSITIVE PERSONAL INFORMATION. NOT A VERIFIED MEDICAL RECORD.',
    'Exported: ' + new Date().toISOString(), ...memories.map(item => '[' + item.category + ' | ' + item.confirmationStatus + '] ' + item.content),
    MEDICAL_DISCLAIMERS.vi].join('\n\n')
  res.send(text)
}))
router.post('/', asyncHandler(async (req, res) => {
  const body = req.body || {}, text = contentValue(body.content)
  if (!categories.includes(body.category) || (body.subject && body.subject !== 'self')) throw new HttpError(400, 'Only your own reported information may be saved.')
  if (body.confirmedByUser !== true) throw new HttpError(400, 'Confirm that this is your own report before saving it.')
  if (await UserMemoryModel.countDocuments({ userId: req.userId, status: visible }) >= (env.memoryMaxPerUser || 500)) throw new HttpError(409, 'Personal memory limit reached.')
  const memory = await UserMemoryModel.create({ userId: req.userId, category: body.category, content: encryptText(text),
    fingerprint: memoryFingerprint(req.userId, body.category, text), source: 'manual', subject: 'self', status: 'active',
    confirmationStatus: 'user_confirmed', verificationStatus: 'verified', medicalStatus: 'confirmed', confidence: 1,
    isLocked: true, lastConfirmedAt: new Date(), expiresAt: body.category === 'past_episode' ? new Date(Date.now() + 90 * 86400000) : null })
  await logMemoryAudit({ memoryId: memory.id, userId: req.userId, action: 'create', performedBy: 'user' })
  res.status(201).json({ memory: publicMemory(memory.toObject()) })
}))
router.delete('/', asyncHandler(async (req, res) => {
  if (req.body?.confirmation !== 'DELETE_MEMORIES') throw new HttpError(400, 'Confirm DELETE_MEMORIES before clearing personal memory.')
  await UserMemorySettingsModel.findOneAndUpdate({ userId: req.userId }, { $set: { memoryEnabled: false, autoExtractionEnabled: false } }, { upsert: true })
  await UserMemoryModel.deleteMany({ userId: req.userId })
  await logMemoryAudit({ memoryId: 'all', userId: req.userId, action: 'delete', performedBy: 'user' })
  res.json({ success: true })
}))
router.patch('/:id', asyncHandler(async (req, res) => {
  const body = req.body || {}
  if (Object.keys(body).some(key => !['content', 'isLocked', 'confirmedByUser', 'category'].includes(key))) throw new HttpError(400, 'Invalid memory update.')
  const memory = await UserMemoryModel.findOne({ id: req.params.id, userId: req.userId, status: visible }).lean()
  if (!memory) throw new HttpError(404, 'Memory not found.')
  const patch = {}
  if (body.isLocked !== undefined) {
    if (typeof body.isLocked !== 'boolean') throw new HttpError(400, 'Invalid lock setting.')
    patch.isLocked = body.isLocked
  }
  if (body.content !== undefined || body.category !== undefined || body.confirmedByUser === true) {
    if (body.confirmedByUser !== true) throw new HttpError(400, 'Confirmation is required.')
    const text = body.content === undefined ? decryptText(memory.content) : contentValue(body.content)
    const category = body.category ?? memory.category
    if (!text || !categories.includes(category) || memory.subject !== 'self') throw new HttpError(400, 'Invalid personal memory.')
    Object.assign(patch, { content: encryptText(text), category, fingerprint: memoryFingerprint(req.userId, category, text),
      confirmationStatus: 'user_confirmed', status: 'active', verificationStatus: 'verified', lastConfirmedAt: new Date(),
      ignoredExpiresAt: null, version: (memory.version || 1) + 1 })
  }
  const updated = await UserMemoryModel.findOneAndUpdate({ id: req.params.id, userId: req.userId, status: visible }, { $set: patch }, { new: true, runValidators: true }).lean()
  if (!updated) throw new HttpError(404, 'Memory not found.')
  await logMemoryAudit({ memoryId: updated.id, userId: req.userId, action: body.isLocked === undefined ? 'edit' : body.isLocked ? 'lock' : 'unlock', performedBy: 'user' })
  res.json({ memory: publicMemory(updated) })
}))
router.delete('/:id', asyncHandler(async (req, res) => {
  const memory = await UserMemoryModel.findOneAndDelete({ id: req.params.id, userId: req.userId }).lean()
  if (!memory) throw new HttpError(404, 'Memory not found.')
  await logMemoryAudit({ memoryId: memory.id, userId: req.userId, action: 'delete', performedBy: 'user' })
  res.json({ success: true })
}))
export default router

