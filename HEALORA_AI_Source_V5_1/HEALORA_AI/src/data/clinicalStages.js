export const CLINICAL_STAGES = {
  intake: {
    vi: 'Đang tiếp nhận thông tin bạn cung cấp...',
    en: 'Reviewing the information you shared...',
  },
  extracting: {
    vi: 'Đang tìm thông tin triệu chứng cần làm rõ...',
    en: 'Identifying symptom details to clarify...',
  },
  graph_query: {
    vi: 'Đang tra cứu tài liệu tham khảo...',
    en: 'Retrieving reference documents...',
  },
  evaluating: {
    vi: 'Đang kiểm tra thông tin và câu hỏi cần bổ sung...',
    en: 'Reviewing information and follow-up questions...',
  },
  composing: {
    vi: 'HEALORA AI đang soạn thông tin tham khảo...',
    en: 'HEALORA AI is preparing health information...',
  },
}

export const CLINICAL_STAGE_KEYS = ['intake', 'extracting', 'graph_query', 'evaluating', 'composing']

export function getClinicalStageText(stageKey, lang = 'vi') {
  const stage = CLINICAL_STAGES[stageKey] || CLINICAL_STAGES.intake
  return lang === 'en' ? stage.en : stage.vi
}
