import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { getMedicalDisclaimer } from '../src/constants/medicalDisclaimer.js'

const root = fileURLToPath(new URL('../', import.meta.url))
const read = (relative) => readFileSync(new URL(relative, `file://${root}`), 'utf8')

test('Vietnamese safety text exactly matches approved copy', () => {
  assert.equal(getMedicalDisclaimer('vi'), 'Lưu ý: Nội dung được tạo bởi trí tuệ nhân tạo (AI), chỉ nhằm mục đích cung cấp thông tin tham khảo, không phải chẩn đoán hay tư vấn y khoa từ bác sĩ và không thay thế việc thăm khám của chuyên gia y tế.')
})
test('English warning explicitly identifies AI and disclaims medical diagnosis', () => {
  assert.match(getMedicalDisclaimer('en'), /artificial intelligence/i)
  assert.match(getMedicalDisclaimer('en'), /not a medical diagnosis/i)
})
test('Unknown locale safely falls back to Vietnamese', () => {
  assert.equal(getMedicalDisclaimer('fr'), getMedicalDisclaimer('vi'))
  assert.equal(getMedicalDisclaimer(undefined), getMedicalDisclaimer('vi'))
})
test('MessageBubble renders disclaimer for assistant content and while streaming', () => {
  const bubble = read('src/components/MessageBubble.jsx')
  assert.match(bubble, /!isUser\s*&&\s*\(content\s*\|\|\s*streaming\)\s*&&\s*<MedicalDisclaimer/)
  assert.match(read('src/components/MedicalDisclaimer.jsx'), /getMedicalDisclaimer\(lang\)/)
})
