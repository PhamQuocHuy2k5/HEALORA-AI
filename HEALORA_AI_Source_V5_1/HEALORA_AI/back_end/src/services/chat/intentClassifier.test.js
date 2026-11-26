import { describe, expect, it } from 'vitest'
import {
  classifyConversationMessage,
  classifyQuickSubtype,
  detectIntent,
  extractSymptomInformation,
  normalizeIntentText,
  streamClarificationReply,
  streamEmergencyReply,
  streamQuickReply,
} from './intentClassifier.js'

describe('HEALORA conversation intent routing', () => {
  it.each([
    ['hello', 'quick', 'greeting'],
    ['alo', 'quick', 'greeting'],
    ['Xin chào', 'quick', 'greeting'],
    ['Cảm ơn bạn', 'quick', 'thanks'],
    ['Tôi bị đau đầu', 'symptom_query'],
    ['I have a headache', 'symptom_query'],
    ['Sốt là gì?', 'general_health'],
    ['What is fever?', 'general_health'],
    ['Huy bị béo', 'third_party'],
    ['Huy bị sốt', 'third_party'],
    ['d', 'unclear'],
    ['fff', 'unclear'],
    ['abc', 'unclear'],
    ['I cannot breathe', 'emergency'],
  ])('routes %s to %s', async (text, expected, subtype) => {
    const result = await detectIntent(text, 'vi')
    expect(result.type).toBe(expected)
    if (subtype) expect(result.subtype).toBe(subtype)
  })

  it('repairs legacy mojibake and normalizes correctly accented Vietnamese', () => {
    expect(normalizeIntentText('Tôi bị đau đầu')).toBe('toi bi dau dau')
    expect(normalizeIntentText('TÃ´i bá»‹ Ä‘au Ä‘áº§u')).toBe('toi bi dau dau')
  })

  it('only treats a meaningful answer to an explicit prior intake question as a follow-up', () => {
    const prior = [{ role: 'assistant', content: 'How old are you, and when did it start?' }]
    expect(classifyConversationMessage('22 tuổi', 'vi', { messages: prior })).toMatchObject({ type: 'symptom_query', isFollowup: true })
    expect(classifyConversationMessage('d', 'vi', { messages: prior })).toMatchObject({ type: 'unclear' })
    expect(classifyConversationMessage('ở chỗ này nè', 'vi', { messages: prior })).toMatchObject({ type: 'conversation' })
  })

  it('keeps a concise relevant answer in a symptom follow-up and still rejects one-character noise', () => {
    const prior = [
      { role: 'user', content: 'Tôi bị đau đầu' },
      { role: 'assistant', content: 'Triệu chứng bắt đầu từ khi nào?' },
    ]
    expect(classifyConversationMessage('Từ hôm qua', 'vi', { messages: prior })).toMatchObject({ type: 'symptom_query', isFollowup: true })
    expect(classifyConversationMessage('d', 'vi', { messages: prior })).toMatchObject({ type: 'unclear' })
  })

  it('routes Vietnamese onset and severity answers back through the active symptom context', () => {
    const prior = [
      { role: 'user', content: 'Nhức đầu' },
      { role: 'assistant', content: 'Triệu chứng của bạn bắt đầu từ khi nào? Mức độ khó chịu ra sao?' },
    ]
    expect(classifyConversationMessage('Mới hôm qua', 'vi', { messages: prior })).toMatchObject({ type: 'symptom_query', isFollowup: true })
    expect(classifyConversationMessage('Đau mức vừa', 'vi', { messages: prior })).toMatchObject({ type: 'symptom_query', isFollowup: true })
  })

  it('extracts multiple explicit symptom details and routes a reported aggravating factor as a follow-up', () => {
    const prior = [
      { role: 'user', content: 'Tôi bị đau bụng' },
      { role: 'assistant', content: 'Triệu chứng bắt đầu khi nào? Mức độ khó chịu ra sao?' },
    ]
    expect(classifyConversationMessage('Hôm qua và rất đau', 'vi', { messages: prior }))
      .toMatchObject({ type: 'symptom_query', isFollowup: true })
    expect(classifyConversationMessage('Ngồi lâu thì đau hơn', 'vi', { messages: prior }))
      .toMatchObject({ type: 'symptom_query', isFollowup: true })
  })

  it('extracts explicitly reported onset, severity, location, frequency, factors and associated symptoms without diagnosing', () => {
    const state = extractSymptomInformation([
      { role: 'user', content: 'Tôi bị đau bụng dưới từ hôm qua, rất đau, thỉnh thoảng đau hơn khi ngồi lâu, đỡ hơn khi nghỉ và kèm buồn nôn.' },
      { role: 'assistant', content: 'Mức độ khó chịu ra sao?' },
    ])
    expect(state).toMatchObject({
      reportedByUser: true,
      onset: 'explicit_time_reference',
      severity: 'severe',
      frequency: 'intermittent',
      bodyLocation: 'bung duoi',
      aggravatingFactors: ['ngoi lau'],
      relievingFactors: ['nghi'],
      associatedSymptoms: ['buon non'],
      asked: { severity: true },
      answered: { onset: true, severity: true, frequency: true, location: true, aggravatingFactor: true, relievingFactor: true, associatedSymptoms: true },
      unanswered: { severity: false },
    })
    expect(state).not.toHaveProperty('diagnosis')
  })

  it('does not infer symptom information from a message that reports none', () => {
    const state = extractSymptomInformation([{ role: 'user', content: 'Xin chào, bạn có thể giải thích RAG không?' }])
    expect(state).toMatchObject({ onset: null, severity: null, frequency: null, bodyLocation: null,
      aggravatingFactors: [], relievingFactors: [], associatedSymptoms: [], emergencyIndicators: false })
  })

  it('preserves explicit positive and negative symptom statements without treating a knowledge question as a report', () => {
    const state = extractSymptomInformation([{ role: 'user', content: 'Tôi không bị sốt, không ho nhưng đau đầu.' }])
    expect(state.symptomAssertions).toEqual([
      { concept: 'fever', status: 'negative', source: 'explicit_user_statement' },
      { concept: 'cough', status: 'negative', source: 'explicit_user_statement' },
      { concept: 'headache', status: 'positive', source: 'explicit_user_statement' },
    ])
    expect(state.hasAffirmedSymptoms).toBe(true)

    const question = extractSymptomInformation([{ role: 'user', content: 'Sốt là gì?' }])
    expect(question.symptomAssertions).toEqual([])
    expect(question.hasAffirmedSymptoms).toBe(false)
  })

  it('anchors a one-word yes/no answer only to the immediately preceding single-symptom question', () => {
    const messages = [
      { role: 'assistant', content: 'Bạn có sốt không?' },
      { role: 'user', content: 'Không.' },
    ]
    expect(classifyConversationMessage('Không', 'vi', { messages })).toMatchObject({ type: 'symptom_query', isFollowup: true })
    expect(extractSymptomInformation(messages).symptomAssertions).toEqual([
      { concept: 'fever', status: 'negative', source: 'explicit_user_statement' },
    ])
    expect(classifyConversationMessage('Không', 'vi', { messages: [
      { role: 'assistant', content: 'Bạn có sốt hoặc ho không?' },
    ] })).not.toMatchObject({ isFollowup: true })
  })

  it('does not confuse nausea with vomiting when parsing explicit denials', () => {
    const state = extractSymptomInformation([{ role: 'user', content: 'Tôi không buồn nôn nhưng có ho.' }])
    expect(state.symptomAssertions).toEqual([
      { concept: 'nausea', status: 'negative', source: 'explicit_user_statement' },
      { concept: 'cough', status: 'positive', source: 'explicit_user_statement' },
    ])
  })

  it('does not mistake a general question addressed to the assistant as a personal symptom report', () => {
    expect(classifyConversationMessage('Cho tôi biết thông tin về đau đầu', 'vi').type).toBe('general_health')
  })

  it('recognizes an explicit health-topic switch and isolates the requested topic from prior symptoms', () => {
    const messages = [
      { role: 'user', content: 'T\u00f4i b\u1ecb \u0111au \u0111\u1ea7u' },
      { role: 'assistant', content: 'Tri\u1ec7u ch\u1ee9ng b\u1eaft \u0111\u1ea7u t\u1eeb khi n\u00e0o?' },
    ]
    expect(classifyConversationMessage('T\u00f4i mu\u1ed1n h\u1ecfi v\u1ec1 dinh d\u01b0\u1ee1ng thay v\u00ec \u0111au \u0111\u1ea7u', 'vi', { messages }))
      .toMatchObject({ type: 'general_health', topicSwitch: true, topicQuery: 'dinh duong', clearPriorContext: true })
    expect(classifyConversationMessage('\u0110\u1ed5i sang dinh d\u01b0\u1ee1ng', 'vi'))
      .toMatchObject({ type: 'general_health', topicSwitch: true, topicQuery: 'dinh duong' })
  })

  it('keeps the existing quick subtype API stable', () => {
    expect(classifyQuickSubtype('Xin chào')).toBe('greeting')
    expect(classifyQuickSubtype('Tôi bị đau đầu')).toBeNull()
  })
})

describe('safe router replies', () => {
  it('returns a clarification instead of the symptom intake template', async () => {
    let output = ''
    await streamClarificationReply('vi', chunk => { output += chunk }, null)
    expect(output).toContain('chưa hiểu ý bạn')
    expect(output).not.toContain('bao nhiêu tuổi')
  })

  it('provides an urgent-care route for emergency language', async () => {
    let output = ''
    await streamEmergencyReply('en', chunk => { output += chunk }, null)
    expect(output).toContain('emergency services now')
  })

  it('treats shortness of breath together with chest pain as an emergency', () => {
    expect(classifyConversationMessage('\u0054\u00f4i kh\u00f3 th\u1edf v\u00e0 \u0111au ng\u1ef1c', 'vi').type).toBe('emergency')
    expect(classifyConversationMessage('I have chest pain and shortness of breath', 'en').type).toBe('emergency')
  })

  it('prioritizes urgent evaluation for sudden severe headache with new speech difficulty', () => {
    expect(classifyConversationMessage('Tôi bị đau đầu đột ngột rất dữ dội và khó nói', 'vi').type).toBe('emergency')
    expect(classifyConversationMessage('I have a sudden severe headache and sudden difficulty speaking', 'en').type).toBe('emergency')
  })

  it('streams a localized greeting', async () => {
    let output = ''
    await streamQuickReply('vi', 'greeting', chunk => { output += chunk }, null)
    expect(output).toContain('HEALORA AI')
  })
})
