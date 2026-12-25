import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  createSessionRefreshGate,
  SESSION_REFRESH_COOLDOWN_MS,
} from '../lib/auth/session-refresh.ts'
import { createRequestReader } from '../lib/projects/read-scope.ts'

test('session refresh coalesces overlapping focus/visibility events and retries after the short cooldown', () => {
  let now = 0
  const gate = createSessionRefreshGate(() => now)
  assert.equal(gate.tryStart(), true)
  assert.equal(gate.tryStart(), false)
  now += SESSION_REFRESH_COOLDOWN_MS
  assert.equal(gate.tryStart(), false, 'still in flight even after cooldown')
  gate.finish()
  assert.equal(gate.tryStart(), true)
  gate.finish()
  assert.equal(gate.tryStart(), false, 'paired visibility event is dropped')
  now += SESSION_REFRESH_COOLDOWN_MS
  assert.equal(
    gate.tryStart(),
    true,
    'later focus still revalidates the session',
  )
  assert.equal(
    createSessionRefreshGate(() => now).tryStart(),
    true,
    'new mount is fresh',
  )
})

test('request reader shares one lazy in-flight privacy read but a new request sees the latest state', async () => {
  let reads = 0
  let hidden = false
  const read = async () => ({ hidden, revision: ++reads })
  const firstRequest = createRequestReader(read)
  assert.equal(reads, 0)
  const first = firstRequest()
  const second = firstRequest()
  assert.equal(first, second)
  assert.deepEqual(await Promise.all([first, second]), [
    { hidden: false, revision: 1 },
    { hidden: false, revision: 1 },
  ])
  hidden = true
  assert.deepEqual(await createRequestReader(read)(), {
    hidden: true,
    revision: 2,
  })
})

test('a failed privacy read fails closed and is retried only in a new scope', async () => {
  let reads = 0
  const read = async () => {
    if (++reads === 1) throw new Error('database unavailable')
    return 'fresh state'
  }
  const failed = createRequestReader(read)
  await assert.rejects(failed(), /database unavailable/)
  await assert.rejects(failed(), /database unavailable/)
  assert.equal(reads, 1)
  assert.equal(await createRequestReader(read)(), 'fresh state')
})
