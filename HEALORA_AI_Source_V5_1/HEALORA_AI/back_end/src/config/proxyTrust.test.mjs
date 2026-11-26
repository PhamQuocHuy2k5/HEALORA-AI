import test from 'node:test'
import assert from 'node:assert/strict'
import { getTrustProxySetting } from './proxyTrust.js'

test('defaults to not trusting any proxy', () => {
  assert.equal(getTrustProxySetting(undefined), false)
  assert.equal(getTrustProxySetting(''), false)
  assert.equal(getTrustProxySetting('false'), false)
})
test('explicit opt-in trusts only loopback proxies', () => {
  assert.equal(getTrustProxySetting('true'), 'loopback')
})
test('rejects ambiguous and dangerous values', () => {
  for (const value of ['1', '0.0.0.0/0', 'uniquelocal', '*', 'TRUE']) {
    assert.throws(() => getTrustProxySetting(value), /TRUST_LOOPBACK_PROXY/)
  }
})
