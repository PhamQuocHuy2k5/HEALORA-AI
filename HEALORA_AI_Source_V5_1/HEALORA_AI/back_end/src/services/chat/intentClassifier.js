import { streamText } from '../llm/streaming.js'

const CP1252 = new Map(Object.entries({
  '€': 0x80, '‚': 0x82, 'ƒ': 0x83, '„': 0x84, '…': 0x85, '†': 0x86, '‡': 0x87,
  'ˆ': 0x88, '‰': 0x89, 'Š': 0x8a, '‹': 0x8b, 'Œ': 0x8c, 'Ž': 0x8e,
  '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97,
  '˜': 0x98, '™': 0x99, 'š': 0x9a, '›': 0x9b, 'œ': 0x9c, 'ž': 0x9e, 'Ÿ': 0x9f,
}))

function repairLegacyText(value) {
  const bytes = []
  let changed = false
  for (const char of value) {
    const code = char.codePointAt(0)
    if (code <= 0xff) bytes.push(code)
    else if (CP1252.has(char)) { bytes.push(CP1252.get(char)); changed = true }
    else return value
  }
  if (!changed) return value
  try { return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(bytes)) } catch { return value }
}

export function normalizeIntentText(value) {
  return repairLegacyText(String(value || '')).normalize('NFKD').toLowerCase()
    .replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, ' ').trim()
}

const QUICK = [
  { subtype: 'greeting', pattern: /^(hi|hello|hey|chao|xin chao|halo|alo|a lo|lo|namaste|good morning|good afternoon|good evening)$/ },
  { subtype: 'thanks', pattern: /^(cam on|thank you|thanks)( ban)?$/ },
  { subtype: 'farewell', pattern: /^(tam biet|goodbye|bye|see you)( nhe)?$/ },
  { subtype: 'bot_identity', pattern: /^(ban la ai|who are you|what are you|what can you do|gioi thieu healora ai)$/ },
]

const SYMPTOMS = /\b(headache|toothache|stomachache|pain|ache|aching|hurts|throbbing|cramp|sore throat|chest pain|back pain|fever|chills|cough|coughing|nausea|vomit|diarrhea|dizzy|dizziness|faint|fatigue|weakness|numbness|tingling|rash|swelling|bleeding|itching|hives|shortness of breath|kh[o]? tho|dau|nhuc|nhuc moi|sot|ho|non|buon non|tieu chay|chong mat|choang|ngat|met moi|te bi|phat ban|sung|chay mau|ngua|kho tho|co giat)\b/
const WEIGHT_TERMS = /\b(beo|map|tang can|giam can|thua can|can nang)\b/
const HEALTH_TERMS = /\b(suc khoe|benh|benh ly|thuoc|trieu chung|dau|sot|ho|dinh duong|beo phi|beo|tang can|giam can|allergy|medicine|health|symptom|fever|pain|headache|cough|weight)\b/
const GENERAL_QUESTION = /\b(la gi|la sao|nghia la gi|thong tin|giai thich|nguyen nhan|the nao|co nen|tac dung|what is|what are|how does|how do|explain|tell me about|information about|side effects)\b/
const TOPIC_SWITCH = /\b(thay vi|instead of|rather than|chuyen(?: chu de)? sang|doi sang|switch(?: the topic)? to|change (?:the )?subject to|change (?:the )?topic to)\b/
const TOPIC_REQUEST_PREFIX = /^(?:(?:toi|minh|em|i)\s+)?(?:(?:muon|can|want to|would like to)\s+)?(?:hoi ve|tim hieu ve|noi ve|ask about|learn about|talk about|information about|explain|tell me about)\s+/u
const SELF_REPORT = /\b(i have|i am|i feel|i ve had|my (head|stomach|chest|back|throat|knee|body)|toi bi|toi dang bi|toi cam thay|toi (dau|sot|ho|kho tho)|minh bi|minh dang bi|minh cam thay|minh (dau|sot|ho|kho tho)|em bi|em dang bi|em cam thay|em (dau|sot|ho|kho tho))\b/
const THIRD_PARTY_RELATION = /\b(con toi|con minh|con em|me toi|ba toi|bo toi|vo toi|chong toi|ban toi|nguoi than|my child|my son|my daughter|my friend|my mother|my father|my partner|someone else)\b/
const SELF_WORDS = new Set(['toi', 'minh', 'em', 'i', 'my'])
// Lightweight, explicit mention extraction for conversation context only. This
// is not a clinical NER model and is never persisted as a medical record.
const SYMPTOM_ASSERTION_TERMS = [
  ['shortness_of_breath', /\b(kho tho|shortness of breath|short of breath|difficulty breathing|trouble breathing)\b/g],
  ['headache', /\b(dau dau|nhuc dau|headaches?|migraine)\b/g],
  ['abdominal_pain', /\b(dau bung|dau da day|stomachache|stomach pain|abdominal pain)\b/g],
  ['anal_pain', /\b(dau hau mon|rectal pain|anal pain)\b/g],
  ['chest_pain', /\b(dau nguc|chest pain)\b/g],
  ['back_pain', /\b(dau lung|back pain)\b/g],
  ['sore_throat', /\b(dau hong|sore throat)\b/g],
  ['fever', /\b(sot|fever|high temperature)\b/g],
  ['cough', /\b(ho|coughing?)\b/g],
  ['dizziness', /\b(chong mat|choang|dizziness?)\b/g],
  ['nausea', /\b(buon non|nausea)\b/g],
  ['vomiting', /(?<!buon )\b(non|vomiting|throwing up)\b/g],
  ['constipation', /\b(tao bon|constipation)\b/g],
  ['rash', /\b(phat ban|rash|hives)\b/g],
]
const EMERGENCY = /\b(kho tho du doi|khong tho duoc|dau nguc du doi|bat tinh|khong danh thuc duoc|dot quy|yeu liet dot ngot|co giat keo dai|dau dau dot ngot(?: rat)? du doi|dau dau du doi.{0,20}dot ngot|dot ngot.{0,20}kho noi|kho noi.{0,20}dot ngot|no khong ro dot ngot|sudden severe headache|sudden worst headache|sudden difficulty speaking|slurred speech|severe difficulty breathing|cannot breathe|cant breathe|crushing chest pain|unconscious|not waking|stroke symptoms|prolonged seizure|suicidal intent|muon tu tu)\b|\b(shortness of breath|short of breath|difficulty breathing|trouble breathing|kho tho)\b.{0,60}\b(chest pain|chest hurts|dau nguc)\b|\b(chest pain|chest hurts|dau nguc)\b.{0,60}\b(shortness of breath|short of breath|difficulty breathing|trouble breathing|kho tho)\b/
const CLINICAL_ANSWER = /^(\d{1,3}\s*(tuoi|thang|nam|ngay|tuan|gio|phut|years?|months?|days?|weeks?|hours?|minutes?)?|co|khong|roi|chua|yes|no|mild|moderate|severe|nhe|vua|nang|rat dau|dau nhieu|rat nhieu|dau du doi|very painful|hurts? a lot|ben trai|ben phai|o dau|luc sang|hom qua|toi qua|moi hom qua|sang nay|moi sang nay|tu hom qua|tu sang nay|ke tu hom qua|dau muc (nhe|vua|nang|du doi)|muc do (nhe|vua|nang|du doi))(\s+.*)?$/
const ASKED_FOR_INTAKE = /\b(how old|when did|how long|how severe|how much does|information still needed|thong tin can bo sung|bao nhieu tuoi|bat dau (tu )?khi nao|muc do|anh huong den sinh hoat)\b/

function extractExplicitFactor(text, patterns) {
  for (const pattern of patterns) {
    const match = text.match(pattern)
    if (match?.[1]) {
      const factor = match[1].split(/\b(?:va|and|kem|along with|nhung|but|do hon khi|nhe hon khi|dau giam khi)\b/)[0].trim().replace(/\s+/g, ' ')
      if (factor) return factor.slice(0, 80)
    }
  }
  return null
}

function isExplicitlyNegated(text, matchIndex) {
  const clause = text.slice(0, matchIndex).split(/[,;.!?]|\b(?:nhung|but|however)\b/).at(-1) || ''
  const prefix = clause.trim().split(/\s+/).slice(-4).join(' ')
  return /(?:^|\s)(?:khong|chua|not|no|never|without|dont|doesnt)(?:\s+[a-z]+){0,2}$/u.test(prefix)
}

function extractSymptomAssertions(messages = []) {
  const assertions = new Map()
  const userTurns = messages.map((message, index) => ({ message, index }))
    .filter(({ message }) => message.role === 'user')

  for (const { message, index } of userTurns) {
    const raw = String(message.content || '')
    const normalizedStatements = raw.split(/[.!?;]+/u).map(normalizeIntentText).filter(Boolean)
    for (const normalized of normalizedStatements) {
    const isGeneralQuestion = GENERAL_QUESTION.test(normalized) && !SELF_REPORT.test(normalized)
    const found = []
    for (const [concept, pattern] of SYMPTOM_ASSERTION_TERMS) {
      pattern.lastIndex = 0
      let match
      while ((match = pattern.exec(normalized))) {
        found.push({ concept, index: match.index, status: isExplicitlyNegated(normalized, match.index) ? 'negative' : 'positive' })
        if (match[0].length === 0) pattern.lastIndex++
      }
    }
    found.sort((left, right) => (left.index ?? 0) - (right.index ?? 0))

    // A one-word response can answer a single symptom question asked in the
    // immediately preceding assistant turn. Do not map ambiguous yes/no
    // answers to a multi-symptom question.
    if (!found.length && /^(khong|co|yes|no)$/u.test(normalized)) {
      const previousAssistant = messages.slice(0, index).filter(item => item.role === 'assistant').at(-1)
      const previousAssistantRaw = String(previousAssistant?.content || '')
      const questionText = normalizeIntentText(previousAssistantRaw)
      const questionTerms = []
      for (const [concept, pattern] of SYMPTOM_ASSERTION_TERMS) {
        pattern.lastIndex = 0
        if (pattern.test(questionText)) questionTerms.push(concept)
      }
      const uniqueTerms = [...new Set(questionTerms)]
      if (/[?？]/u.test(previousAssistantRaw) && /\b(khong|co|does|do you|any|have)\b/u.test(questionText) && uniqueTerms.length === 1) {
        found.push({ concept: uniqueTerms[0], status: /^(khong|no)$/u.test(normalized) ? 'negative' : 'positive' })
      }
    }

    if (isGeneralQuestion && !SELF_REPORT.test(normalized) && !found.some(item => item.status === 'negative')) continue
    const words = normalized.split(/\s+/).filter(Boolean)
    const directFragment = words.length >= 2 && words.length <= 5
    if (!SELF_REPORT.test(normalized) && !found.some(item => item.status === 'negative') && !directFragment) continue

    for (const item of found) {
      assertions.set(item.concept, {
        concept: item.concept,
        status: item.status,
        source: 'explicit_user_statement',
      })
    }
    }
  }
  return [...assertions.values()]
}

/** Extract only explicitly user-reported symptom attributes; this is transient routing context, not a diagnosis or stored record. */
export function extractSymptomInformation(messages = []) {
  const userMessages = messages.filter(message => message.role === 'user').map(message => normalizeIntentText(message.content))
  const assistantText = normalizeIntentText(messages.filter(message => message.role === 'assistant').map(message => message.content).join(' '))
  const userText = userMessages.join(' ')
  const symptomAssertions = extractSymptomAssertions(messages)
  const ageMatch = userText.match(/\b(\d{1,3})\s*(tuoi|years? old|yo)\b/)
  const durationMatch = userText.match(/\b(\d{1,3})\s*(ngay|tuan|thang|gio|phut|days?|weeks?|months?|hours?|minutes?)\b/)
  const severity = /\b(rat dau|dau nhieu|rat nhieu|dau du doi|severe|very painful|hurts? a lot|excruciating)\b/.test(userText)
    ? 'severe'
    : /\b(dau vua|dau muc vua|muc do vua|vua phai|moderate|medium pain)\b/.test(userText)
      ? 'moderate'
      : /\b(dau nhe|nhe|mild|slight pain)\b/.test(userText) ? 'mild' : null
  const onset = /\b(hom qua|toi qua|moi hom qua|sang nay|moi sang nay|tu hom qua|tu sang nay|yesterday|today|started|since)\b/.test(userText)
    ? 'explicit_time_reference'
    : durationMatch ? 'explicit_duration' : null
  const frequency = /\b(lien tuc|khong ngung|constant|continuously|all the time)\b/.test(userText)
    ? 'constant'
    : /\b(thinh thoang|luc co luc khong|intermittent|occasionally|comes and goes)\b/.test(userText)
      ? 'intermittent'
      : /\b(thuong xuyen|frequently|often)\b/.test(userText) ? 'frequent' : null
  const aggravatingFactor = extractExplicitFactor(userText, [
    /\b(?:dau|nhuc|kho chiu|trieu chung)\s+(?:hon|nang hon|tang len)\s+(?:khi|sau|luc|with|after|when)\s+(.{2,60})/,
    /\b(?:thinh thoang\s+)?(.{1,40}?)\s+(?:thi\s+)?(?:dau|nhuc|kho chiu|trieu chung)\s+(?:hon|nang hon|tang len)\b/,
    /\b(?:worse|worsens|more painful|aggravated)\s+(?:with|after|when|by)\s+(.{2,60})/,
  ])
  const relievingFactor = extractExplicitFactor(userText, [
    /\b(?:dau|nhuc|kho chiu|trieu chung)\s+(?:giam|nhe hon|do hon)\s+(?:khi|sau|luc)\s+(.{2,60})/,
    /\b(?:do hon|nhe hon|less painful|improved)\s+(?:khi|with|after|when)\s+(.{2,60})/,
    /\b(?:better|relieved|improves)\s+(?:with|after|when|by)\s+(.{2,60})/,
  ])
  const locationMatch = userText.match(/\b(?:dau|nhuc|te|ngua|sung|pain|ache)\s+(?:o\s+)?(?:vung\s+)?(dau|bung(?: tren| duoi)?|nguc|lung(?: tren| duoi)?|hong|co|hong|hau mon|throat|chest|back|lower abdomen|upper abdomen)(?=\s|$)/)
  const associatedMatch = userText.match(/\b(?:kem theo|kem|cung voi|along with|together with)\s+(.{2,80})/)
  const answered = {
    age: Boolean(ageMatch),
    onset: Boolean(onset),
    severity: Boolean(severity),
    frequency: Boolean(frequency),
    location: Boolean(locationMatch),
    aggravatingFactor: Boolean(aggravatingFactor),
    relievingFactor: Boolean(relievingFactor),
    associatedSymptoms: Boolean(associatedMatch),
  }
  const asked = {
    age: /how old|bao nhieu tuoi/.test(assistantText),
    onset: /when did|how long|bat dau (tu )?khi nao|tu khi nao/.test(assistantText),
    severity: /how severe|how much does|muc do|anh huong den sinh hoat/.test(assistantText),
    frequency: /how often|how frequently|tan suat/.test(assistantText),
    location: /where does it hurt|where is the pain|vi tri nao|o dau/.test(assistantText),
    aggravatingFactor: /what makes .* worse|worse with|yeu to nao .* nang hon|dau hon khi/.test(assistantText),
    relievingFactor: /what makes .* better|relieved by|yeu to nao .* giam|do hon khi/.test(assistantText),
    associatedSymptoms: /other symptoms|any other symptoms|trieu chung nao khac|kem theo/.test(assistantText),
  }
  return {
    reportedByUser: userMessages.length > 0,
    symptomAssertions,
    hasAffirmedSymptoms: symptomAssertions.some(item => item.status === 'positive'),
    age: ageMatch ? Number(ageMatch[1]) : null,
    onset,
    duration: durationMatch ? { value: Number(durationMatch[1]), unit: durationMatch[2] } : null,
    severity,
    frequency,
    bodyLocation: locationMatch?.[1] || null,
    aggravatingFactors: aggravatingFactor ? [aggravatingFactor] : [],
    relievingFactors: relievingFactor ? [relievingFactor] : [],
    associatedSymptoms: associatedMatch ? [associatedMatch[1].trim()] : [],
    emergencyIndicators: EMERGENCY.test(userText),
    asked,
    answered,
    unanswered: Object.fromEntries(Object.keys(asked).map(key => [key, asked[key] && !answered[key]])),
  }
}

export function classifyQuickSubtype(text) {
  const normalized = normalizeIntentText(text)
  return QUICK.find(item => item.pattern.test(normalized))?.subtype || null
}

function hasLowSignalShape(normalized) {
  const words = normalized.split(/\s+/).filter(Boolean)
  if (words.length !== 1) return false
  const word = words[0]
  if (word.length > 5) return false
  if (/^(.)\1{2,}$/.test(word) || !/[aeiouy]/.test(word)) return true
  if (word.length >= 3) {
    const steps = Array.from(word, char => char.charCodeAt(0))
    if (steps.slice(1).every((code, index) => code - steps[index] === 1) ||
        steps.slice(1).every((code, index) => code - steps[index] === -1)) return true
  }
  return false
}

function extractNewTopic(normalized) {
  const switchCue = normalized.match(TOPIC_SWITCH)
  if (!switchCue) return null
  const cue = switchCue[0]
  const cueIndex = switchCue.index
  const before = normalized.slice(0, cueIndex).trim()
  const after = normalized.slice(cueIndex + cue.length).trim()
  const directTarget = normalized.match(/\b(?:chuyen(?: chu de)? sang|doi sang|switch(?: the topic)? to|change (?:the )?subject to|change (?:the )?topic to)\s+(.+)$/u)
  const beforeHasRequest = /\b(?:hoi ve|tim hieu ve|noi ve|ask about|learn about|talk about|information about|explain|tell me about)\b/u.test(before)
  const afterHasRequest = /\b(?:hoi ve|tim hieu ve|noi ve|ask about|learn about|talk about|information about|explain|tell me about)\b/u.test(after)
  const beforeHasHealthTopic = HEALTH_TERMS.test(before)
  let target = directTarget?.[1] || (beforeHasRequest || (beforeHasHealthTopic && !afterHasRequest) ? before : after)
  target = target.replace(TOPIC_REQUEST_PREFIX, '').trim()
  if (!target || !HEALTH_TERMS.test(target)) return null
  return target
}

export function classifyConversationMessage(text, lang = 'vi', { messages = [] } = {}) {
  const raw = String(text || '').trim()
  const normalized = normalizeIntentText(raw)
  if (!normalized) return { type: 'unclear', confidence: 1 }
  const subtype = classifyQuickSubtype(raw)
  if (subtype) return { type: 'quick', subtype, confidence: 1 }
  if (EMERGENCY.test(normalized)) return { type: 'emergency', confidence: 0.98 }
  if (hasLowSignalShape(normalized)) return { type: 'unclear', confidence: 0.95 }

  const topicQuery = extractNewTopic(normalized)
  if (topicQuery) return { type: 'general_health', topicSwitch: true, topicQuery, clearPriorContext: true, confidence: 0.9 }

  const hasSymptom = SYMPTOMS.test(normalized)
  const generalQuestion = GENERAL_QUESTION.test(normalized) && !SELF_REPORT.test(normalized)
  const isRelationship = THIRD_PARTY_RELATION.test(normalized)
  const first = normalized.split(' ')[0]
  const namedThirdParty = !SELF_WORDS.has(first) && /^[a-z]{2,}$/.test(first) && /^(bi|dang|co|mac)\b/.test(normalized.slice(first.length).trim())
  const thirdParty = isRelationship || namedThirdParty
  const selfReport = SELF_REPORT.test(normalized) && hasSymptom
  const priorAssistant = messages.filter(message => message.role === 'assistant').at(-1)?.content || ''
  const priorAssistantNormalized = normalizeIntentText(priorAssistant)
  const directSymptomAnswer = /^(khong|co|yes|no)$/u.test(normalized) && /\?/u.test(priorAssistant) &&
    (() => {
      const concepts = SYMPTOM_ASSERTION_TERMS.filter(([, pattern]) => {
        pattern.lastIndex = 0
        return pattern.test(priorAssistantNormalized)
      }).map(([concept]) => concept)
      return new Set(concepts).size === 1 && /\b(khong|co|yes|no|have|does|any)\b/u.test(priorAssistantNormalized)
    })()
  const currentTurnState = extractSymptomInformation([{ role: 'user', content: raw }])
  const hasExtractedIntakeDetail = currentTurnState.onset || currentTurnState.duration || currentTurnState.severity ||
    currentTurnState.frequency || currentTurnState.bodyLocation || currentTurnState.aggravatingFactors.length ||
    currentTurnState.relievingFactors.length || currentTurnState.associatedSymptoms.length
  const isMeaningfulIntakeAnswer = normalized.length > 1 && (CLINICAL_ANSWER.test(normalized) || hasExtractedIntakeDetail)
  const isIntakeFollowup = (isMeaningfulIntakeAnswer && ASKED_FOR_INTAKE.test(priorAssistantNormalized)) || directSymptomAnswer

  if (generalQuestion && HEALTH_TERMS.test(normalized)) return { type: 'general_health', confidence: 0.9 }
  if (thirdParty && (hasSymptom || WEIGHT_TERMS.test(normalized))) {
    return { type: 'third_party', symptomReport: hasSymptom, subjectName: namedThirdParty ? raw.split(/\s+/)[0] : undefined, confidence: 0.86 }
  }
  if (selfReport) return { type: 'symptom_query', subject: 'self', ...(isIntakeFollowup ? { isFollowup: true } : {}), confidence: 0.9 }
  if (hasSymptom && !generalQuestion) return { type: 'symptom_query', subject: isIntakeFollowup ? 'followup' : 'unspecified', ...(isIntakeFollowup ? { isFollowup: true } : {}), confidence: isIntakeFollowup ? 0.82 : 0.72 }

  if (isIntakeFollowup) {
    return { type: 'symptom_query', subject: 'followup', isFollowup: true, confidence: 0.82 }
  }

  const words = normalized.split(/\s+/).filter(Boolean)
  if (normalized.length < 2 || words.every(word => word.length < 2)) return { type: 'unclear', confidence: 0.99 }
  if (thirdParty) return { type: 'third_party', symptomReport: false, subjectName: namedThirdParty ? raw.split(/\s+/)[0] : undefined, confidence: 0.8 }
  if (HEALTH_TERMS.test(normalized)) return { type: 'general_health', confidence: 0.7 }
  return { type: 'conversation', confidence: 0.65 }
}

export async function detectIntent(text, lang = 'vi', options = {}) {
  return classifyConversationMessage(text, lang, options)
}

const QUICK_REPLIES = {
  greeting_vi: '\u0043\u0068\u00e0\u006f \u0062\u1ea1\u006e! M\u00ecnh l\u00e0 HEALORA AI. B\u1ea1n mu\u1ed1n t\u00ecm hi\u1ec3u \u0111i\u1ec1u g\u00ec h\u00f4m nay?',
  greeting_en: 'Hello! I am HEALORA AI, an assistant for general health information. What would you like to learn today?',
  thanks_vi: 'C\u1ea3m \u01a1n b\u1ea1n! M\u00ecnh c\u00f2n c\u00f3 th\u1ec3 gi\u00fap g\u00ec kh\u00f4ng?',
  thanks_en: "You're welcome! Feel free to ask if you have more questions.",
  farewell_vi: 'T\u1ea1m bi\u1ec7t! Ch\u00fac b\u1ea1n m\u1ea1nh kh\u1ecfe.',
  farewell_en: 'Goodbye! Take care.',
  bot_identity_vi: 'M\u00ecnh l\u00e0 HEALORA AI, tr\u1ee3 l\u00fd cung c\u1ea5p th\u00f4ng tin s\u1ee9c kh\u1ecfe tham kh\u1ea3o, kh\u00f4ng ch\u1ea9n \u0111o\u00e1n b\u1ec7nh. B\u1ea1n mu\u1ed1n t\u00ecm hi\u1ec3u \u0111i\u1ec1u g\u00ec?',
  bot_identity_en: 'I am HEALORA AI, an assistant for general health information. I do not diagnose conditions. What would you like to learn about?',
}

export async function streamQuickReply(lang, subtype, onChunk, signal) {
  const text = QUICK_REPLIES[`${subtype}_${lang}`] || QUICK_REPLIES.greeting_vi
  return streamText(text, onChunk, signal, { thinkingDelayMs: 80, tokenDelayMs: 4 })
}

export async function streamClarificationReply(lang, onChunk, signal) {
  const text = lang === 'en'
    ? 'I did not understand that message. Could you rephrase it or tell me what you would like to know?'
    : '\u004d\u00ecnh ch\u01b0a hi\u1ec3u \u00fd b\u1ea1n. B\u1ea1n c\u00f3 th\u1ec3 vi\u1ebft c\u00e2u h\u1ecfi \u0111\u1ea7y \u0111\u1ee7 h\u01a1n kh\u00f4ng?'
  return streamText(text, onChunk, signal, { thinkingDelayMs: 40, tokenDelayMs: 2 })
}

export async function streamEmergencyReply(lang, onChunk, signal) {
  const text = lang === 'en'
    ? 'If you or someone else is having severe trouble breathing, is unconscious, or may be having a stroke, contact local emergency services now. Do not wait for an AI response.'
    : '\u004e\u1ebfu b\u1ea1n ho\u1eb7c ng\u01b0\u1eddi kh\u00e1c \u0111ang kh\u00f3 th\u1edf nghi\u00eam tr\u1ecdng, b\u1ea5t t\u1ec9nh ho\u1eb7c c\u00f3 d\u1ea5u hi\u1ec7u \u0111\u1ed9t qu\u1ef5, h\u00e3y g\u1ecdi c\u1ea5p c\u1ee9u \u0111\u1ecba ph\u01b0\u01a1ng ngay. \u0110\u1eebng ch\u1edd ph\u1ea3n h\u1ed3i t\u1eeb AI.'
  return streamText(text, onChunk, signal, { thinkingDelayMs: 0, tokenDelayMs: 0 })
}

export async function streamRefusalReply(lang, onChunk, signal) {
  const text = lang === 'en'
    ? 'I can help with general health information, but I do not diagnose conditions. What health topic would you like to learn about?'
    : '\u004d\u00ecnh c\u00f3 th\u1ec3 h\u1ed7 tr\u1ee3 th\u00f4ng tin s\u1ee9c kh\u1ecfe tham kh\u1ea3o, nh\u01b0ng kh\u00f4ng ch\u1ea9n \u0111o\u00e1n b\u1ec7nh. B\u1ea1n mu\u1ed1n t\u00ecm hi\u1ec3u ch\u1ee7 \u0111\u1ec1 n\u00e0o?'
  return streamText(text, onChunk, signal, { thinkingDelayMs: 80, tokenDelayMs: 4 })
}
