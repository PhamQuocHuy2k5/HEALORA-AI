import { beforeEach, describe, expect, it, vi } from 'vitest'

const callLLM = vi.fn(async () => 'Bạn muốn tìm hiểu thông tin nào về cân nặng của Huy?')
const retrieveLocalDocumentsHybrid = vi.fn(async () => [])

vi.mock('../../config/env.js', () => ({ env: { ragProvider: 'local', aiProvider: 'ollama', ollamaChatModel: 'qwen2.5:3b' } }))
vi.mock('../llm/llmClient.js', () => ({ callLLM }))
vi.mock('../rag/localRetrieval.js', () => ({ retrieveLocalDocumentsHybrid }))
vi.mock('../memory/memoryRetrieval.js', () => ({ getActiveMemoryContext: vi.fn(async () => ({ promptBlock: '', memoriesUsed: [] })) }))

const { generateReply } = await import('./generateReply.js')

describe('conversation router regression', () => {
  beforeEach(() => { vi.clearAllMocks() })

  it('routes a third-party weight concern to contextual Ollama without symptom intake or RAG', async () => {
    const result = await generateReply({ messages: [{ role: 'user', content: 'Huy bị béo' }], specialtyId: 'general', lang: 'vi' })
    expect(result.performanceMeta.responseIntent).toBe('third_party')
    expect(result.fullReplyText).not.toMatch(/bao nhiêu tuổi|bắt đầu từ khi nào|mức độ khó chịu/i)
    expect(callLLM).toHaveBeenCalledOnce()
    expect(callLLM.mock.calls[0][0].messages[0].content).toContain('Do not start symptom intake')
    expect(retrieveLocalDocumentsHybrid).not.toHaveBeenCalled()
    expect(result.fullReplyText).toContain('không thay thế việc thăm khám')
  })

  it('routes one-character noise to clarification instead of age, duration and severity questions', async () => {
    const result = await generateReply({ messages: [{ role: 'user', content: 'd' }], specialtyId: 'general', lang: 'vi' })
    expect(result.performanceMeta.intent).toBe('unclear')
    expect(result.fullReplyText).toContain('chưa hiểu ý bạn')
    expect(result.fullReplyText).not.toMatch(/bao nhiêu tuổi|bắt đầu từ khi nào|mức độ khó chịu/i)
    expect(callLLM).not.toHaveBeenCalled()
    expect(retrieveLocalDocumentsHybrid).not.toHaveBeenCalled()
  })

  it('answers general health questions without personal intake and without requiring a RAG hit', async () => {
    const result = await generateReply({ messages: [{ role: 'user', content: 'Sốt là gì?' }], specialtyId: 'general', lang: 'vi' })
    expect(result.performanceMeta.responseIntent).toBe('general_health')
    expect(callLLM).toHaveBeenCalledOnce()
    expect(retrieveLocalDocumentsHybrid).toHaveBeenCalledOnce()
    expect(result.fullReplyText).not.toMatch(/Information still needed|Cần thêm thông tin/i)
    expect(result.fullReplyText).toContain('không thay thế việc thăm khám')
  })
})
