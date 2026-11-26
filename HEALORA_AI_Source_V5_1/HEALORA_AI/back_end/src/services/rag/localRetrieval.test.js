import { describe, expect, it, vi, beforeEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { loadLocalCorpus, validateDocument, documentValidationIssue, documentHash, retrieveLocalDocuments, retrieveLocalDocumentsHybrid } from './localRetrieval.js'
import { missingSymptomQuestions, generateLocalReply } from './localReply.js'
import { generateReply } from '../chat/generateReply.js'
import { callLLM } from '../llm/llmClient.js'

vi.mock('../../config/env.js', () => ({ env: { ragProvider: 'local', aiProvider: 'ollama', ollamaChatModel: 'qwen2.5:3b' } }))
vi.mock('../llm/llmClient.js', () => ({ callLLM: vi.fn() }))
vi.mock('../memory/memoryRetrieval.js', () => ({ getActiveMemoryContext: vi.fn(async () => ({ promptBlock: '', memoriesUsed: [] })) }))
vi.mock('../graphrag/adaptiveContext.js', () => ({ computeAdaptiveContext: vi.fn(() => { throw new Error('Neo4j must not be called in local RAG') }) }))

// Keep unit tests deterministic while anchoring the validation clock to the
// reviewed corpus itself, not a stale retrieval date hardcoded in this test.
const corpusFixture = JSON.parse(readFileSync(new URL('./corpus.json', import.meta.url), 'utf8'))
const now = Date.parse(corpusFixture[0].retrievedAt) + 1
describe('reviewed local document retrieval', () => {
  it('retrieves genuine source-backed material in Vietnamese and English and does not invent a match', () => {
    const docs = loadLocalCorpus(now)
    expect(retrieveLocalDocuments('Tôi bị Đau đầu', docs)[0].id).toContain('headache')
    expect(retrieveLocalDocuments('fever for two days', docs)[0].scope).toContain('Adults only')
    expect(retrieveLocalDocuments('đau khớp gối', docs)).toEqual([])
  })
  it('adds a semantic synonym match only when it clears the similarity and margin thresholds', async () => {
    const docs = loadLocalCorpus(now)
    const vectors = [[1, 0], [0, 1]]
    const query = [0.8, 0.6]
    const result = await retrieveLocalDocumentsHybrid('pounding pain in my head', docs, {
      embedTexts: vi.fn(async texts => texts.length === 1 ? [query] : vectors),
    })
    expect(result[0].id).toContain('headache')
  })
  it('falls back to lexical retrieval when semantic evidence is weak or embedding service fails', async () => {
    const docs = loadLocalCorpus(now)
    const weak = await retrieveLocalDocumentsHybrid('knee pain', docs, {
      embedTexts: vi.fn(async texts => texts.length === 1 ? [[0.7, 0.7]] : [[1, 0], [0, 1]]),
    })
    expect(weak).toEqual([])
    const fallback = await retrieveLocalDocumentsHybrid('I have a headache', docs, { embedTexts: vi.fn(async () => { throw new Error('offline') }) })
    expect(fallback[0].id).toContain('headache')
  })
  it('rejects a high-similarity semantic result when its explicit health topic conflicts', async () => {
    const docs = loadLocalCorpus(now)
    const result = await retrieveLocalDocumentsHybrid('knee joint pain', docs, {
      embedTexts: vi.fn(async texts => texts.length === 1 ? [[0.99, 0.01]] : [[1, 0], [0, 1]]),
    })
    expect(result).toEqual([])
  })
  it('rejects changed content, missing rights metadata, unapproved hosts and stale documents', () => {
    const doc = loadLocalCorpus(now)[0]
    expect(validateDocument(doc, now)).toBe(true)
    expect(documentValidationIssue(doc, now)).toBeNull()
    expect(validateDocument({ ...doc, text: doc.text + ' altered' }, now)).toBe(false)
    expect(validateDocument({ ...doc, license: undefined }, now)).toBe(false)
    expect(documentValidationIssue(doc, Date.parse(doc.reviewBy))).toBe('review_window_expired')
    const spoof = { ...doc, url: 'https://attacker.example/article' }
    spoof.sha256 = documentHash(spoof)
    expect(validateDocument(spoof, now)).toBe(false)
    expect(documentValidationIssue(spoof, now)).toBe('source_host_not_allowed')
    expect(() => loadLocalCorpus(Date.parse(doc.reviewBy) + 1)).toThrow()
  })
  it('asks for missing details and does not repeat provided age, duration and severity', () => {
    expect(missingSymptomQuestions([{ role: 'user', content: 'Tôi đau đầu' }], 'vi')).toHaveLength(2)
    expect(missingSymptomQuestions([{ role: 'user', content: 'Tôi 22 tuổi, đau đầu nhẹ 2 ngày' }], 'vi')).toEqual([])
  })
})
describe('local RAG answer boundary', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.useRealTimers()
    vi.spyOn(Date, 'now').mockReturnValue(now)
    vi.mocked(callLLM).mockResolvedValue('Thông tin tham khảo [fake](https://attacker.example/) [99].')
  })
  it('uses Ollama to render reviewed source material and adds verified links with licence metadata', async () => {
    const result = await generateLocalReply({ messages: [{ role: 'user', content: 'Tôi đau đầu' }] })
    expect(callLLM).toHaveBeenCalledOnce()
    expect(callLLM.mock.calls[0][0].messages[0].content).toContain(loadLocalCorpus(now)[0].text)
    expect(result.fullReplyText).not.toContain(loadLocalCorpus(now)[0].text)
    expect(result.fullReplyText).toContain('https://www.nhs.uk/symptoms/headaches/')
    expect(result.fullReplyText).toContain('Open Government Licence v3.0')
    expect(result.fullReplyText).not.toContain('attacker.example')
    expect(result.fullReplyText).not.toContain('[99]')
    expect(result.performanceMeta.graphUsed).toBe(false)
    expect(result.performanceMeta.generationUsed).toBe(true)
  })
  it('uses Ollama contextual generation without inventing a source when retrieval has no match', async () => {
    const result = await generateLocalReply({ messages: [{ role: 'user', content: 'đau khớp gối' }] })
    expect(result.fullReplyText).not.toContain('nhs.uk')
    expect(result.performanceMeta.sourcesUsed).toEqual([])
    expect(callLLM).toHaveBeenCalledOnce()
    expect(result.performanceMeta.answerMode).toBe('ollama_generated')
    expect(result.performanceMeta.generationUsed).toBe(true)
  })
  it('passes selected owner memory to contextual generation and reports its use', async () => {
    const memoryContext = {
      promptBlock: '[USER-REPORTED PERSONAL CONTEXT]\\n- [ALLERGY] User reports penicillin allergy',
      memoriesUsed: [{ id: 'memory-1', category: 'allergy', confirmationStatus: 'user_confirmed' }],
    }
    const result = await generateLocalReply({
      messages: [{ role: 'user', content: 'What should I discuss about my penicillin allergy?' }],
      lang: 'en', intent: { type: 'general_health' }, memoryContext,
    })
    expect(callLLM.mock.calls[0][0].messages[0].content).toContain(memoryContext.promptBlock)
    expect(result.memoriesUsed).toEqual(memoryContext.memoriesUsed)
  })
  it.each(['My child has a fever', 'Tôi 12 tuổi và bị sốt', 'Tôi bị sốt'])('does not apply adult-only sources without appropriate age context: %s', async content => {
    const result = await generateLocalReply({ messages: [{ role: 'user', content }] })
    expect(result.performanceMeta.sourcesUsed).toEqual([])
    expect(callLLM).toHaveBeenCalledOnce()
  })
  it('uses the current topic rather than citing a matching earlier question', async () => {
    const result = await generateLocalReply({ messages: [{ role: 'user', content: 'Tôi đau đầu' }, { role: 'user', content: 'Còn đau khớp gối thì sao?' }] })
    expect(result.performanceMeta.sourcesUsed).toEqual([])
    expect(callLLM).toHaveBeenCalledOnce()
  })
  it('allows adult fever references when adult context is explicit', async () => {
    const result = await generateLocalReply({ messages: [{ role: 'user', content: 'Tôi 25 tuổi bị sốt 2 ngày' }] })
    expect(result.performanceMeta.sourcesUsed.some(id => id.includes('fever'))).toBe(true)
    expect(callLLM).toHaveBeenCalledOnce()
  })
  it('does not apply a parent age to a question about a child', async () => {
    const result = await generateLocalReply({ messages: [{ role: 'user', content: 'Tôi 30 tuổi' }, { role: 'user', content: 'Bé bị sốt thì sao?' }] })
    expect(result.performanceMeta.sourcesUsed).toEqual([])
    expect(callLLM).toHaveBeenCalledOnce()
  })
  it('buffers percentage tokens before output, includes disclaimer and bypasses Neo4j and static demos', async () => {
    vi.mocked(callLLM).mockImplementation(async ({ onChunk }) => {
      onChunk?.('92'); onChunk?.('%'); return 'Risk 92%'
    })
    const chunks = []
    const result = await generateReply({ messages: [{ role: 'user', content: 'Tôi đau đầu' }], specialtyId: 'health_consultation',
      userId: 'u', isSuggestionDemo: true, suggestionId: 'disease_1', onChunk: chunk => chunks.push(chunk) })
    expect(chunks.join('')).toBe(result.fullReplyText)
    expect(result.fullReplyText).not.toContain('92%')
    expect(result.fullReplyText).toContain('không thay thế việc thăm khám')
    expect(result.performanceMeta.modelMode).toBe('local_conversation_router')
  })
})
