import { apiUrl } from './api'

export async function fetchSmartTitle(text, lang = 'vi') {
  if (!shouldGenerateSmartTitle(text)) return text.trim().slice(0, 30)
  try {
    const res = await fetch(apiUrl('/api/chat/generate-title'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, lang }),
    })
    if (res.ok) {
      const data = await res.json()
      if (data?.title) return data.title
    }
  } catch (err) {
    console.warn('Failed to fetch smart title:', err)
  }
  return text.trim().slice(0, 30)
}

export function shouldGenerateSmartTitle(text) {
  const normalized = String(text || '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
  const words = normalized.match(/[a-z0-9]+/g) || []
  const vowels = normalized.match(/[aeiouy]/g) || []
  return normalized.length >= 12 && words.length >= 3 && vowels.length >= 3
}

export async function streamAssistantReply({ messages, specialtyId, lang, isSuggestionDemo, suggestionId, conversationId, signal, onToken, onStatus }) {
  try {
    return await streamFromBackend({ messages, specialtyId, lang, isSuggestionDemo, suggestionId, conversationId, signal, onToken, onStatus })
  } catch (err) {
    if (err.name === 'AbortError') throw err
    if (err.userMessage) throw err
    throw new Error('AI service is temporarily unavailable.')
  }
}

function getGuestSessionId() {
  try {
    let id = localStorage.getItem('medai_guest_id')
    if (!id) {
      id = 'g_' + Math.random().toString(36).slice(2, 11) + Date.now().toString(36)
      localStorage.setItem('medai_guest_id', id)
    }
    return id
  } catch {
    return ''
  }
}

async function streamFromBackend({ messages, specialtyId, lang, isSuggestionDemo, suggestionId, conversationId, signal, onToken, onStatus }) {
  const headers = { 'Content-Type': 'application/json' }
  const guestId = getGuestSessionId()
  if (guestId) {
    headers['X-Guest-Session-ID'] = guestId
  }

  const res = await fetch(apiUrl('/api/chat'), {
    method: 'POST',
    headers,
    credentials: 'include',
    signal,
    body: JSON.stringify({ messages, specialtyId, lang, isSuggestionDemo, suggestionId, conversationId }),
  })

  if (!res.ok) {
    const errorBody = res.status === 429 ? await res.json().catch(() => ({})) : {}
    const publicMessage = typeof errorBody.error === 'string' && errorBody.error.trim().length <= 500
      ? errorBody.error.trim()
      : null
    const err = new Error('AI service is temporarily unavailable.')
    err.status = res.status
    if (res.status === 429 && publicMessage) err.userMessage = publicMessage
    throw err
  }

  if (!res.body) throw new Error('Chat API response body is empty')

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let full = ''
  let pendingBuffer = ''
  let streamError = false
  // Strip server-side control sequences so they never flash as raw text during streaming.
  // They're still accumulated in `full` and parsed by MessageBubble after streaming ends.
  const CONTROL_MARKER_RE = /(__MEMORIES_USED__:[\s\S]*$|\[SymptomChecklist:[\s\S]*?\])/g

  const emitVisible = (text) => {
    if (!onToken || !text) return
    const visible = text.replace(CONTROL_MARKER_RE, '')
    if (visible) onToken(visible)
  }

  const processChunkText = (text) => {
    const combined = pendingBuffer + text
    pendingBuffer = ''
    const statusPrefix = '__STATUS__:'
    let cursor = 0
    let visibleAccum = ''

    while (cursor < combined.length) {
      const markerIndex = combined.indexOf(statusPrefix, cursor)
      if (markerIndex < 0) {
        let heldLength = 0
        for (let length = 1; length < statusPrefix.length; length += 1) {
          if (combined.endsWith(statusPrefix.slice(0, length))) heldLength = length
        }
        const safeEnd = combined.length - heldLength
        if (safeEnd > cursor) visibleAccum += combined.slice(cursor, safeEnd)
        pendingBuffer = combined.slice(safeEnd)
        break
      }

      visibleAccum += combined.slice(cursor, markerIndex)
      const lineEnd = combined.indexOf('\n', markerIndex)
      if (lineEnd < 0) {
        pendingBuffer = combined.slice(markerIndex)
        break
      }

      const stage = combined.slice(markerIndex + statusPrefix.length, lineEnd)
      if (/^[a-zA-Z0-9_]+$/.test(stage)) {
        if (stage === 'error') streamError = true
        else onStatus?.(stage)
      } else {
        visibleAccum += combined.slice(markerIndex, lineEnd + 1)
      }
      cursor = lineEnd + 1
      if (streamError) break
    }

    if (visibleAccum) {
      full += visibleAccum
      emitVisible(visibleAccum)
    }
  }

  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      const chunk = decoder.decode(value, { stream: true })
      if (!chunk) continue
      processChunkText(chunk)
    }

    const finalChunk = decoder.decode()
    if (finalChunk) {
      processChunkText(finalChunk)
    }
    if (pendingBuffer) {
      if (pendingBuffer.startsWith('__STATUS__:') || '__STATUS__:'.startsWith(pendingBuffer)) {
        streamError = true
      } else {
        full += pendingBuffer
        emitVisible(pendingBuffer)
      }
      pendingBuffer = ''
    }
  } finally {
    reader.releaseLock()
  }
  if (streamError || !full.trim()) throw new Error('AI service is temporarily unavailable.')
  return full
}
