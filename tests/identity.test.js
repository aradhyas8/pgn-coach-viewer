import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeUsername, resolveIdentity } from '../src/identity.js'

test('normalizeUsername trims, strips @ and lowercases', () => {
  assert.equal(normalizeUsername('  @Aradhyas8 '), 'aradhyas8')
  assert.equal(normalizeUsername(undefined), '')
})

test('a manually picked side always wins', () => {
  assert.deepEqual(
    resolveIdentity({ mode: 'b', username: 'alice', headers: { White: 'Alice', Black: 'Bob' } }),
    { side: 'b', source: 'manual' },
  )
  assert.deepEqual(resolveIdentity({ mode: 'w', username: '', headers: {} }), { side: 'w', source: 'manual' })
})

test('auto matches username against White or Black headers case-insensitively', () => {
  const headers = { White: 'Alice', Black: 'Bob' }
  assert.deepEqual(resolveIdentity({ mode: 'auto', username: '@ALICE', headers }), { side: 'w', source: 'username' })
  assert.deepEqual(resolveIdentity({ mode: 'auto', username: ' bob ', headers }), { side: 'b', source: 'username' })
})

test('auto falls back to White when username is empty or matches nobody', () => {
  assert.deepEqual(resolveIdentity({ mode: 'auto', username: '', headers: { White: 'Alice', Black: 'Bob' } }), { side: 'w', source: 'default' })
  assert.deepEqual(resolveIdentity({ mode: 'auto', username: 'carol', headers: { White: 'Alice', Black: 'Bob' } }), { side: 'w', source: 'unmatched' })
  assert.deepEqual(resolveIdentity({ mode: 'auto', username: 'carol', headers: {} }), { side: 'w', source: 'unmatched' })
})
