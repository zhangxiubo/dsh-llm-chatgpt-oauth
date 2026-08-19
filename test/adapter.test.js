import test from 'node:test'
import assert from 'node:assert/strict'
import { createCodexAdapter } from '../src/adapter.js'
import { apply, PROVIDER } from '../src/index.js'

const emptyStore = {
  async read() { return undefined },
  async list() { return [] },
  async modify(_provider, fn) { return fn(undefined) },
  async delete() {},
}

test('adapter exposes the openai-codex model catalog and reasoning metadata', async () => {
  const adapter = createCodexAdapter({ credentials: emptyStore })
  const models = await adapter.listModels(PROVIDER)
  assert.ok(models.some((model) => model.id === 'gpt-5.4'))

  const resolved = await adapter.resolveModel(PROVIDER, 'gpt-5.4')
  assert.equal(resolved.id, 'gpt-5.4')
  assert.ok(resolved.context.contextWindow > 0)
  assert.ok(resolved.reasoning.efforts.some((effort) => effort.id === 'high'))
})

test('Cordis apply registers exactly the openai-codex route', () => {
  const registrations = []
  apply({
    get: () => undefined,
    llm: {
      registerAdapter(routes, adapter) {
        registrations.push({ routes, adapter })
        return { replace() {} }
      },
    },
  })
  assert.equal(registrations.length, 1)
  assert.deepEqual(registrations[0].routes, [PROVIDER])
})
