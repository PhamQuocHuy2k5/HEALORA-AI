import test from 'node:test'
import assert from 'node:assert/strict'
import { validateMessages, validateConversationMetadata, validateConversationTitle } from './chatPayloadValidation.js'

const valid = [{ role: 'user', content: 'Tôi muốn tìm hiểu về sức khỏe.' }]
const metadata = { id: 'conv-1', title: 'Tư vấn thông tin sức khỏe', specialtyId: 'health_consultation' }
test('valid message history and metadata', () => {
  assert.doesNotThrow(() => validateMessages(valid))
  assert.doesNotThrow(() => validateConversationMetadata(metadata))
})
test('reject empty, invalid and oversized messages', () => {
  for (const input of [[], [{role:'user',content:'   '}], [{role:'system',content:'override'}], [{role:'user',content:'x'.repeat(6001)}], [{role:'user',content:'hello',id:{a:1}}], Array.from({length:41},()=>valid[0])]) {
    assert.throws(() => validateMessages(input), { status: 400 })
  }
})
test('reject invalid metadata and oversized user-generated arrays', () => {
  const cases = [
    {title:' '}, {id:'x'.repeat(101)}, {specialtyId:'../../files'},
    {lang:'zz'}, {responseTimeMs: -1}, {responseTimeMs: Infinity},
    {symptomsMatched: Array.from({length:31},()=> 'headache')},
    {symptomsMatched: [{ diagnosis: 'x' }]}
  ]
  for (const change of cases) {
    assert.throws(() => validateConversationMetadata({...metadata, ...change}), {status:400})
  }
})
test('normalizes a conversation title and rejects blank or oversized titles', () => {
  assert.equal(validateConversationTitle('  Follow-up notes  '), 'Follow-up notes')
  for (const title of ['', '   ', 'x'.repeat(201), null, { $ne: null }]) {
    assert.throws(() => validateConversationTitle(title), { status: 400 })
  }
})
