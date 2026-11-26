import { describe, expect, it, vi } from 'vitest'
import { fetchSmartTitle, shouldGenerateSmartTitle, streamAssistantReply } from '../aiService.js'

describe('low-signal chat routing helpers', () => {
  it.each(['fff', 'd', 'abc', 'alo', 'Xin chào', 'Sốt là gì?'])('does not request an LLM-generated title for short input: %s', async text => {
    expect(shouldGenerateSmartTitle(text)).toBe(false)
    globalThis.fetch = vi.fn()
    expect(await fetchSmartTitle(text, 'vi')).toBe(text)
    expect(globalThis.fetch).not.toHaveBeenCalled()
  })

  it('keeps smart title generation for a substantive first message', () => {
    expect(shouldGenerateSmartTitle('Tôi bị đau đầu từ hôm qua và muốn tìm hiểu thông tin')).toBe(true)
  })
})

describe('streamAssistantReply', () => {
  it('propagates backend unavailability without emitting an AI answer', async () => {
    globalThis.fetch = vi.fn(async () => {
      throw new Error('ECONNREFUSED')
    })

    const onToken = vi.fn()
    await expect(streamAssistantReply({
      messages: [{ role: 'user', content: 'Tôi bị đau ngực' }],
      specialtyId: 'health_consultation',
      lang: 'vi',
      onToken,
    })).rejects.toThrow('AI service is temporarily unavailable.')
    expect(onToken).not.toHaveBeenCalled()
  })

  it('still propagates AbortError to the caller', async () => {
    globalThis.fetch = vi.fn(async () => {
      throw new DOMException('Aborted', 'AbortError')
    })

    await expect(
      streamAssistantReply({
        messages: [{ role: 'user', content: 'hi' }],
        specialtyId: 'general',
        lang: 'en',
      }),
    ).rejects.toMatchObject({ name: 'AbortError' })
  })

  it('does not turn an HTTP error response into assistant content', async () => {
    globalThis.fetch = vi.fn(async () => {
      return { ok: false, status: 503, json: async () => ({ error: 'internal database connection string' }) }
    })

    const onToken = vi.fn()
    await expect(streamAssistantReply({
      messages: [{ role: 'user', content: 'Hello' }],
      specialtyId: 'general',
      lang: 'en',
      onToken,
    })).rejects.toThrow('AI service is temporarily unavailable.')
    expect(onToken).not.toHaveBeenCalled()
  })

  it('shows the backend guest quota message instead of misreporting an AI outage', async () => {
    globalThis.fetch = vi.fn(async () => ({
      ok: false,
      status: 429,
      json: async () => ({ error: 'Bạn đã dùng hết lượt chat miễn phí. Vui lòng đăng nhập.' }),
    }))

    await expect(streamAssistantReply({
      messages: [{ role: 'user', content: 'fff' }],
      specialtyId: 'health_consultation',
      lang: 'vi',
    })).rejects.toMatchObject({
      status: 429,
      userMessage: 'Bạn đã dùng hết lượt chat miễn phí. Vui lòng đăng nhập.',
    })
  })

  it('parses and emits __STATUS__ markers while stripping them from text', async () => {
    const encoder = new TextEncoder()
    const chunks = [
      encoder.encode('__STATUS__:intake\n'),
      encoder.encode('__STATUS__:extracting\n'),
      encoder.encode('__STATUS__:composing\nXin '),
      encoder.encode('chào bạn!'),
    ]

    let readIndex = 0
    const mockStream = {
      getReader: () => ({
        read: async () => {
          if (readIndex < chunks.length) {
            return { value: chunks[readIndex++], done: false }
          }
          return { value: undefined, done: true }
        },
        releaseLock: () => {},
      }),
    }

    globalThis.fetch = vi.fn(async () => ({
      ok: true,
      status: 200,
      body: mockStream,
    }))

    const capturedStatuses = []
    let capturedText = ''

    const result = await streamAssistantReply({
      messages: [{ role: 'user', content: 'Chào' }],
      specialtyId: 'health_consultation',
      lang: 'vi',
      onToken: (c) => { capturedText += c },
      onStatus: (s) => capturedStatuses.push(s),
    })

    expect(capturedStatuses).toEqual(['intake', 'extracting', 'composing'])
    expect(capturedText).toBe('Xin chào bạn!')
    expect(capturedText).not.toContain('__STATUS__')
    expect(result).toBe('Xin chào bạn!')
  })

  it('recognizes a fragmented error status and rejects the partial answer', async () => {
    const encoder = new TextEncoder()
    const chunks = [
      encoder.encode('__STATUS__:composing\nPartial answer\n__STA'),
      encoder.encode('TUS__:error\n'),
    ]
    let readIndex = 0
    const mockStream = {
      getReader: () => ({
        read: async () => readIndex < chunks.length
          ? { value: chunks[readIndex++], done: false }
          : { value: undefined, done: true },
        releaseLock: () => {},
      }),
    }
    globalThis.fetch = vi.fn(async () => ({ ok: true, status: 200, body: mockStream }))
    let visible = ''

    await expect(streamAssistantReply({
      messages: [{ role: 'user', content: 'Hello' }],
      specialtyId: 'general',
      lang: 'en',
      onToken: chunk => { visible += chunk },
    })).rejects.toThrow('AI service is temporarily unavailable.')

    expect(visible).toBe('Partial answer\n')
  })
})
