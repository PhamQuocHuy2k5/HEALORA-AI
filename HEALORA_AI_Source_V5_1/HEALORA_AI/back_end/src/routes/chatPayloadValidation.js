import { HttpError } from '../utils/httpError.js'

const MAX_MESSAGES = 40
const MAX_MESSAGE_LENGTH = 6000
const MAX_CONVERSATION_CHARACTERS = 24000
const MAX_SYMPTOMS = 30

/** Validate untrusted user-supplied chat history before invoking the model or MongoDB. */
export function validateMessages(messages) {
  if (!Array.isArray(messages) || messages.length === 0) {
    throw new HttpError(400, 'Missing conversation messages.')
  }
  if (messages.length > MAX_MESSAGES) {
    throw new HttpError(400, `A conversation cannot exceed ${MAX_MESSAGES} messages.`)
  }
  let totalLength = 0
  for (const message of messages) {
    if (!message || !['user', 'assistant'].includes(message.role) ||
        typeof message.content !== 'string' || !message.content.trim()) {
      throw new HttpError(400, 'Invalid or empty message content.')
    }
    if (message.content.length > MAX_MESSAGE_LENGTH) {
      throw new HttpError(400, `Each message cannot exceed ${MAX_MESSAGE_LENGTH} characters.`)
    }
    if (message.id !== undefined &&
        (typeof message.id !== 'string' || message.id.length > 100)) {
      throw new HttpError(400, 'Invalid message identifier.')
    }
    totalLength += message.content.length
  }
  if (totalLength > MAX_CONVERSATION_CHARACTERS) {
    throw new HttpError(400, 'Conversation content exceeds the allowed limit.')
  }
}

/** Prevent malformed, oversized or unsupported metadata entering stored health conversations. */
export function validateConversationMetadata(payload) {
  const { id, title, specialtyId, lang, responseTimeMs, symptomsMatched } = payload ?? {}
  if (typeof id !== 'string' || !id.trim() || id.length > 100 ||
      typeof title !== 'string' || !title.trim() || title.length > 200 ||
      typeof specialtyId !== 'string' || !/^[a-z_]{1,60}$/.test(specialtyId)) {
    throw new HttpError(400, 'Invalid conversation metadata.')
  }
  if (lang !== undefined && !['vi', 'en'].includes(lang)) {
    throw new HttpError(400, 'Unsupported conversation language.')
  }
  if (responseTimeMs !== undefined &&
      (typeof responseTimeMs !== 'number' || !Number.isFinite(responseTimeMs) ||
       responseTimeMs < 0 || responseTimeMs > 3_600_000)) {
    throw new HttpError(400, 'Invalid response time.')
  }
  if (symptomsMatched !== undefined &&
      (!Array.isArray(symptomsMatched) || symptomsMatched.length > MAX_SYMPTOMS ||
       !symptomsMatched.every(s => typeof s === 'string' && s.length <= 150))) {
    throw new HttpError(400, 'Invalid matched symptoms.')
  }
}

export function validateConversationTitle(title) {
  if (typeof title !== 'string' || !title.trim() || title.trim().length > 200) {
    throw new HttpError(400, 'Conversation title must be between 1 and 200 characters.')
  }
  return title.trim()
}
