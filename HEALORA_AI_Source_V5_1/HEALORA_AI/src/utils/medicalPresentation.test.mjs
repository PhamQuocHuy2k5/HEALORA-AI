import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parseUnverifiedConditionScore, UNVERIFIED_MEDICAL_SCORE } from './medicalPresentation.js'

test('removes unsupported probability without losing condition name', () => {
  assert.deepEqual(parseUnverifiedConditionScore('1. Đau nửa đầu: 85% xác suất'), { number: '1', condition: 'Đau nửa đầu' })
})
test('recognizes percentage in parentheses', () => {
  assert.deepEqual(parseUnverifiedConditionScore('2. Migraine (43%)'), { number: '2', condition: 'Migraine' })
})
test('recognizes English probability lines', () => {
  assert.deepEqual(parseUnverifiedConditionScore('3. Flu 20% chance'), { number: '3', condition: 'Flu' })
})
test('does not treat invalid percent as diagnosis', () => {
  assert.equal(parseUnverifiedConditionScore('2. Diagnosis 105%'), null)
})
test('does not interfere with normal ordered text', () => {
  assert.equal(parseUnverifiedConditionScore('1. Tìm hỗ trợ y tế'), null)
})
test('provides clear uncertainty in both supported languages', () => {
  assert.match(UNVERIFIED_MEDICAL_SCORE.vi, /không phải xác suất mắc bệnh/i)
  assert.match(UNVERIFIED_MEDICAL_SCORE.en, /not a calibrated disease probability/i)
})

test('message renderer never displays unvalidated percentage gauge', () => {
  const component = readFileSync(new URL('../components/MessageBubble.jsx', import.meta.url), 'utf8')
  assert.doesNotMatch(component, /renderPercentCircle|disease-pct-circle-wrapper/)
  assert.match(component, /parseUnverifiedConditionScore\(cleanLine\)/)
  assert.match(component, /UNVERIFIED_MEDICAL_SCORE/)
})
