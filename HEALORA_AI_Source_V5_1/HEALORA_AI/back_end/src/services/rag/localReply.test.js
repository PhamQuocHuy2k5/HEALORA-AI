import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../llm/llmClient.js', () => ({ callLLM: vi.fn() }))
vi.mock('./localRetrieval.js', () => ({ retrieveLocalDocumentsHybrid: vi.fn() }))

import { callLLM } from '../llm/llmClient.js'
import { retrieveLocalDocumentsHybrid } from './localRetrieval.js'
import { generateLocalReply, missingSymptomQuestions } from './localReply.js'

beforeEach(() => {
  callLLM.mockReset().mockResolvedValue('Thông tin tham khảo về đau đầu, được diễn đạt bằng tiếng Việt.')
  retrieveLocalDocumentsHybrid.mockReset().mockResolvedValue([])
})

describe('adaptive symptom follow-up questions', () => {
  it('does not repeat age, onset or daily-impact details the user already provided', () => {
    const questions = missingSymptomQuestions([{
      role: 'user',
      content: 'I am 30 years old. My headache started yesterday and affects my daily activities.',
    }], 'en')

    expect(questions).toEqual([])
  })

  it('recognizes Vietnamese daily-activity impact without asking the same question again', () => {
    const questions = missingSymptomQuestions([{
      role: 'user',
      content: 'Tôi 30 tuổi, đau đầu từ hôm qua và ảnh hưởng đến sinh hoạt hằng ngày.',
    }], 'vi')

    expect(questions).toEqual([])
  })

  it('only asks for the missing details', () => {
    const questions = missingSymptomQuestions([{
      role: 'user',
      content: 'I am 30 years old. I have a headache and it affects my daily activities.',
    }], 'en')

    expect(questions).toHaveLength(1)
    expect(questions[0]).toMatch(/When did/i)
  })

  it('does not start a symptom intake for a general source question', () => {
    const questions = missingSymptomQuestions([{
      role: 'user',
      content: 'What does the reviewed reference say about headaches and urgent warning signs?',
    }], 'en')

    expect(questions).toEqual([])
  })

  it('does not start a symptom intake for a general Vietnamese information request', () => {
    const questions = missingSymptomQuestions([{
      role: 'user',
      content: 'Cho tôi biết thông tin về đau đầu theo tài liệu tham khảo.',
    }], 'vi')

    expect(questions).toEqual([])
  })

  it('does not start onset/severity intake for a denial-only symptom statement', () => {
    expect(missingSymptomQuestions([{ role: 'user', content: 'Tôi không bị sốt.' }], 'vi')).toEqual([])
  })

  it('retains focused intake when the user denies one symptom but affirms another', () => {
    expect(missingSymptomQuestions([{ role: 'user', content: 'Tôi không sốt nhưng bị đau đầu.' }], 'vi')).toHaveLength(2)
  })

  it('passes explicit affirmed and denied symptoms to Ollama as temporary context', async () => {
    retrieveLocalDocumentsHybrid.mockResolvedValue([{
      id: 'headache-reference-test', title: 'Headaches',
      text: 'Headache information describes general self-care and when to seek help based on symptoms.',
      url: 'https://www.nhs.uk/symptoms/headaches/', sourceVersion: 'reviewed-2026-11-17',
      rightsReviewedAt: '2026-11-17', scope: 'General information',
    }])
    const result = await generateLocalReply({
      messages: [{ role: 'user', content: 'Tôi không sốt nhưng bị đau đầu.' }],
      lang: 'vi',
    })
    const prompt = callLLM.mock.calls[0][0].messages[0].content
    expect(prompt).toContain('Preserve negative symptom statements as negative')
    expect(prompt).toContain('"concept":"fever","status":"negative"')
    expect(prompt).toContain('"concept":"headache","status":"positive"')
    expect(result.performanceMeta.generationUsed).toBe(true)
  })

  it('keeps follow-up questions when the user reports their own symptoms', () => {
    const questions = missingSymptomQuestions([{
      role: 'user',
      content: 'Tôi bị đau đầu.',
    }], 'vi')

    expect(questions).toHaveLength(2)
  })

  it('tracks Vietnamese onset and severity answers across assistant follow-up turns', () => {
    const initialAssistant = 'Triệu chứng của bạn bắt đầu từ khi nào? Mức độ khó chịu ra sao?'
    const afterOnset = [
      { role: 'user', content: 'Tôi bị nhức đầu' },
      { role: 'assistant', content: initialAssistant },
      { role: 'user', content: 'Mới hôm qua' },
    ]
    expect(missingSymptomQuestions(afterOnset, 'vi')).toEqual([
      'Mức độ khó chịu ra sao, có ảnh hưởng sinh hoạt không?',
    ])

    const afterSeverity = [
      ...afterOnset,
      { role: 'assistant', content: 'Mức độ khó chịu ra sao, có ảnh hưởng sinh hoạt không?' },
      { role: 'user', content: 'Đau mức vừa' },
    ]
    expect(missingSymptomQuestions(afterSeverity, 'vi')).toEqual([])
  })

  it('recognizes onset and severe intensity reported together instead of asking for intensity again', () => {
    expect(missingSymptomQuestions([{
      role: 'user', content: 'Tôi bị đau đầu từ hôm qua và rất đau',
    }], 'vi')).toEqual([])
  })

  it('acknowledges an explicitly reported aggravating factor and keeps its value out of persistent state', async () => {
    const messages = [
      { role: 'user', content: 'Tôi bị đau lưng' },
      { role: 'assistant', content: 'Triệu chứng bắt đầu khi nào? Mức độ khó chịu ra sao?' },
      { role: 'user', content: 'Ngồi lâu thì đau hơn' },
    ]
    const result = await generateLocalReply({ messages, lang: 'vi' })
    expect(result.fullReplyText).toContain('Mình đã ghi nhận thông tin bạn vừa cung cấp.')
    expect(result.fullReplyText).toContain('Triệu chứng của bạn bắt đầu từ khi nào?')
    expect(result.performanceMeta).toMatchObject({ answerMode: 'contextual_intake_acknowledgment', generationUsed: false })
    expect(callLLM).not.toHaveBeenCalled()
    expect(retrieveLocalDocumentsHybrid).not.toHaveBeenCalled()
  })

  it('does not ask symptom intake questions for third-party weight concerns or unclear input', () => {
    expect(missingSymptomQuestions([{ role: 'user', content: 'Huy b\u1ecb b\u00e9o' }], 'vi')).toEqual([])
    expect(missingSymptomQuestions([{ role: 'user', content: 'd' }], 'vi')).toEqual([])
  })
})

describe('source-grounded Vietnamese answers', () => {
  it('drops stale symptom context and retrieves only the new topic after an explicit topic switch', async () => {
    const latest = 'T\u00f4i mu\u1ed1n h\u1ecfi v\u1ec1 dinh d\u01b0\u1ee1ng thay v\u00ec \u0111au \u0111\u1ea7u'
    const messages = [
      { role: 'user', content: 'T\u00f4i b\u1ecb \u0111au \u0111\u1ea7u' },
      { role: 'assistant', content: 'Tri\u1ec7u ch\u1ee9ng c\u1ee7a b\u1ea1n b\u1eaft \u0111\u1ea7u t\u1eeb khi n\u00e0o?' },
      { role: 'user', content: latest },
    ]

    const result = await generateLocalReply({ messages, lang: 'vi' })

    expect(retrieveLocalDocumentsHybrid).toHaveBeenCalledWith('dinh duong')
    expect(callLLM.mock.calls[0][0].messages.slice(1)).toEqual([{ role: 'user', content: latest }])
    expect(result.performanceMeta).toMatchObject({ responseIntent: 'general_health', generationUsed: true })
    expect(result.fullReplyText).not.toMatch(/b\u1eaft \u0111\u1ea7u t\u1eeb khi n\u00e0o|m\u1ee9c \u0111\u1ed9 kh\u00f3 ch\u1ecbu ra sao/i)
  })

  it('summarizes English references with Ollama and appends only the verified citation', async () => {
    retrieveLocalDocumentsHybrid.mockResolvedValue([{
      id: 'headache-reference-test',
      title: 'Headaches',
      text: 'Headache self-care information includes hydration, regular meals and rest.',
      url: 'https://www.nhs.uk/symptoms/headaches/',
      sourceVersion: 'reviewed-2026-11-17',
      rightsReviewedAt: '2026-11-17',
      scope: 'General information',
    }])

    const result = await generateLocalReply({
      messages: [{ role: 'user', content: 'Tôi bị nhức đầu' }],
      lang: 'vi',
    })
    const prompt = callLLM.mock.calls[0][0].messages[0].content

    expect(prompt).toContain('diễn đạt lại bằng tiếng Việt')
    expect(prompt).toContain('không chép nguyên đoạn nguồn')
    expect(result.fullReplyText).toContain('Thông tin tham khảo về đau đầu')
    expect(result.fullReplyText).toContain('https://www.nhs.uk/symptoms/headaches/')
    expect(result.fullReplyText).not.toContain('Headache self-care information includes')
    expect(result.performanceMeta.answerMode).toBe('ollama_grounded')
    expect(result.performanceMeta.generationUsed).toBe(true)
    expect(result.performanceMeta.sourcesUsed).toEqual(['headache-reference-test'])
  })

  it('retries an answer containing another writing system with stricter Vietnamese instructions', async () => {
    retrieveLocalDocumentsHybrid.mockResolvedValue([{
      id: 'headache-reference-test', title: 'Headaches',
      text: 'Headache self-care information includes hydration, regular meals and rest.',
      url: 'https://www.nhs.uk/symptoms/headaches/', sourceVersion: 'reviewed-2026-11-17',
      rightsReviewedAt: '2026-11-17', scope: 'General information',
    }])
    callLLM.mockReset()
      .mockResolvedValueOnce('Bạn đang đau头疼. 请 nghỉ ngơi.')
      .mockResolvedValueOnce('Bạn đang nhức đầu. Hãy nghỉ ngơi và uống đủ nước.')

    const result = await generateLocalReply({
      messages: [{ role: 'user', content: 'Nhức đầu' }], lang: 'vi',
    })

    expect(callLLM).toHaveBeenCalledTimes(2)
    expect(callLLM.mock.calls[1][0].messages[0].content).toContain('RESPONSE VALIDATION FAILED')
    expect(result.fullReplyText).not.toMatch(/[\u3400-\u4dbf\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/u)
  })

  it('detects and repairs an English alias fused into a Vietnamese word using retrieved source metadata', async () => {
    retrieveLocalDocumentsHybrid.mockResolvedValue([{
      id: 'headache-reference-test', title: 'Headaches', aliases: ['headache', 'đau đầu'],
      text: 'Headache self-care information includes hydration, regular meals and rest.',
      url: 'https://www.nhs.uk/symptoms/headaches/', sourceVersion: 'reviewed-2026-11-17',
      rightsReviewedAt: '2026-11-17', scope: 'General information',
    }])
    callLLM.mockReset()
      .mockResolvedValueOnce('Bạn có thể nghỉ ngơi khi đauheadache kéo dài.')
      .mockResolvedValueOnce('Nếu khó chịu, hãy nghỉ ngơi và tham khảo nội dung nguồn phù hợp.')

    const result = await generateLocalReply({
      messages: [{ role: 'user', content: 'Nhức đầu' }], lang: 'vi',
    })

    expect(callLLM).toHaveBeenCalledTimes(2)
    expect(callLLM.mock.calls[1][0].messages[0].content).toContain('RESPONSE VALIDATION FAILED')
    expect(result.fullReplyText).not.toMatch(/đauheadache/i)
  })

  it('uses a reviewed source fallback when Ollama output remains unsafe', async () => {
    retrieveLocalDocumentsHybrid.mockResolvedValue([{
      id: 'headache-reference-test', title: 'Headaches', text: 'Headache self-care information includes hydration, regular meals and rest.',
      summaryVi: 'Reviewed local source summary for general self-care and seeking professional help when needed.',
      url: 'https://www.nhs.uk/symptoms/headaches/', sourceVersion: 'reviewed-2026-11-17', rightsReviewedAt: '2026-11-17', scope: 'General information',
    }])
    callLLM.mockReset().mockResolvedValue('\u4e2d\u6587')

    const result = await generateLocalReply({
      messages: [{ role: 'user', content: 'headache' }], lang: 'vi',
    })
    expect(callLLM).toHaveBeenCalledTimes(2)
    expect(result.fullReplyText).toContain('Reviewed local source summary')
    expect(result.performanceMeta).toMatchObject({ answerMode: 'reviewed_source_fallback', generationAttempted: true, generationUsed: false, generationFallbackReason: 'output_validation_failed' })
  })

  it('uses an explicit safe abstention when generation fails without a reviewed source', async () => {
    callLLM.mockReset().mockRejectedValue(new Error('simulated upstream failure'))
    const result = await generateLocalReply({
      messages: [{ role: 'user', content: 'Tell me about an unsupported health topic.' }], lang: 'en',
    })
    expect(result.fullReplyText).toContain('could not produce a sufficiently safe response')
    expect(result.fullReplyText).toContain('No relevant reviewed source was retrieved')
    expect(result.performanceMeta).toMatchObject({ answerMode: 'safe_abstention_fallback', generationAttempted: true, generationUsed: false })
    expect(result.performanceMeta.sourcesUsed).toEqual([])
  })



  it('retries known unsupported headache claims and removes model questions handled by the intake flow', async () => {
    retrieveLocalDocumentsHybrid.mockResolvedValue([{
      id: 'headache-information-2026-11-17', title: 'Headaches',
      text: 'Headache self-care includes hydration and rest.',
      url: 'https://www.nhs.uk/symptoms/headaches/', sourceVersion: 'reviewed-2026-11-17',
      rightsReviewedAt: '2026-11-17', scope: 'General information',
    }])
    callLLM.mockReset()
      .mockResolvedValueOnce('Đau đầu có thể do thiếu chất dinh dưỡng. Bạn có chóng mặt không?')
      .mockResolvedValueOnce('Nguồn tham khảo nêu việc uống đủ nước và nghỉ ngơi. Bạn có muốn biết thêm không?')

    const result = await generateLocalReply({ messages: [{ role: 'user', content: 'Tôi bị nhức đầu' }], lang: 'vi' })

    expect(callLLM).toHaveBeenCalledTimes(2)
    expect(callLLM.mock.calls[1][0].messages[0].content).toContain('Do not ask questions')
    expect(result.fullReplyText).toContain('Nguồn tham khảo nêu việc uống đủ nước và nghỉ ngơi.')
    expect(result.fullReplyText).not.toContain('Bạn có muốn biết thêm không?')
    expect(result.fullReplyText).toContain('Triệu chứng của bạn bắt đầu từ khi nào?')
  })
})
