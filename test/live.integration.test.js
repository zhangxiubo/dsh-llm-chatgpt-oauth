import test from 'node:test'
import assert from 'node:assert/strict'
import { apply, PROVIDER } from '../src/index.js'

const enabled = process.env.RUN_LIVE_CODEX === '1'

test('live ChatGPT OAuth stream', { skip: !enabled }, async () => {
  const registrations = []
  apply({
    get: () => undefined,
    inject() {},
    llm: {
      registerConfigurableProviders() {
        return { replace() {} }
      },
      registerAdapter(routes, adapter) {
        registrations.push({ routes, adapter })
        return { replace() {} }
      },
    },
  })
  const adapter = registrations[0].adapter
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 120000)
  let text = ''
  let finish
  try {
    for await (const chunk of adapter.stream({
      provider: PROVIDER,
      model: process.env.CODEX_MODEL || 'gpt-5.4',
      messages: [{ role: 'user', content: [{ type: 'text', text: 'Reply with exactly: hello' }] }],
      signal: controller.signal,
    })) {
      if (chunk.type === 'text-delta') text += chunk.text
      if (chunk.type === 'finish') finish = chunk.reason
    }
  } finally {
    clearTimeout(timeout)
  }
  assert.deepEqual(finish, { kind: 'stop' })
  assert.equal(text.trim().toLowerCase(), 'hello')
})
