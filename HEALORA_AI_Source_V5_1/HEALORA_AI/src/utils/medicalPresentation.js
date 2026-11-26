/**
 * The source model may generate a numbered list of conditions followed by a
 * percentage. These uncalibrated numbers must NEVER be rendered as disease
 * probabilities or visual risk gauges in a health-information product.
 * Keep only the condition name; make the uncertainty visible to the user.
 */
export function parseUnverifiedConditionScore(line) {
  if (typeof line !== 'string') return null
  const text = line.trim().replace(/[*#_`]/g, '').trim()
  const match = text.match(/^(\d+)\.\s*(.+?)\s*(?::|\s)?\s*~?(\d{1,3})%\s*(?:xác suất|khả năng|ước tính|probability|percent|chance|prob)?\s*$/i) ||
    text.match(/^(\d+)\.\s*(.+?)\s*\(\s*(\d{1,3})%\s*\)\s*$/i)
  if (!match || Number(match[3]) > 100) return null
  const condition = match[2].replace(/[:\s]+$/, '').trim()
  if (!condition) return null
  return { number: match[1], condition }
}

export const UNVERIFIED_MEDICAL_SCORE = Object.freeze({
  vi: 'AI có đề cập một tỷ lệ chưa được kiểm chứng. Đây không phải xác suất mắc bệnh hoặc kết quả chẩn đoán.',
  en: 'The AI mentioned an unverified percentage. It is not a calibrated disease probability or medical diagnosis.',
})
