import test from 'node:test'
import assert from 'node:assert/strict'
import { createCodexAdapter } from '../src/adapter.js'
import { apply, PROVIDER, SETTINGS_NAMESPACE } from '../src/index.js'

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

test('Cordis apply registers the active route and Models-page provider directory', () => {
  const registrations = []
  const directories = []
  apply({
    get: () => undefined,
    inject() {},
    llm: {
      registerConfigurableProviders(entries) {
        directories.push(entries)
        return { replace(next) { directories.push(next) } }
      },
      registerAdapter(routes, adapter) {
        registrations.push({ routes, adapter })
        return { replace() {} }
      },
    },
  })

  assert.equal(registrations.length, 1)
  assert.deepEqual(registrations[0].routes, [PROVIDER])
  assert.deepEqual(directories, [[{
    provider: PROVIDER,
    displayName: 'OpenAI Codex (ChatGPT)',
    settingsNs: SETTINGS_NAMESPACE,
    settingsPath: [],
  }]])
})

test('settings attach and updates replace directory metadata and adapter profiles live', () => {
  let settingsValue = {
    displayName: 'OAuth from settings',
    streamIdleTimeoutMs: 12345,
    bootstrapFromCodexCli: false,
    headers: { 'X-Test': 'one' },
  }
  let watcher
  let settingsCleanup
  let registeredNamespace
  let registeredBase
  let adapter
  const directories = []

  const scope = {
    get() { return settingsValue },
    watch(callback) {
      watcher = callback
      return () => {}
    },
  }
  const settingsContext = {
    settings: {
      register(namespace, _schema, options) {
        registeredNamespace = namespace
        registeredBase = options.base
        options.validate?.(settingsValue)
        return scope
      },
    },
    effect(register) {
      settingsCleanup = register()
      return settingsCleanup
    },
  }
  const base = { displayName: 'Composition base' }
  apply({
    fiber: { state: 2 },
    get: () => undefined,
    inject(dependencies, callback) {
      assert.deepEqual(dependencies, ['settings'])
      callback(settingsContext)
    },
    llm: {
      registerConfigurableProviders(entries) {
        directories.push(entries)
        return { replace(next) { directories.push(next) } }
      },
      registerAdapter(_routes, value) {
        adapter = value
        return { replace() {} }
      },
    },
  }, base)

  assert.equal(registeredNamespace, SETTINGS_NAMESPACE)
  assert.equal(registeredBase, base)
  assert.equal(directories.at(-1)[0].displayName, 'OAuth from settings')
  let profile = adapter.config.profiles().get(PROVIDER)
  assert.equal(profile.displayName, 'OAuth from settings')
  assert.equal(profile.streamIdleTimeoutMs, 12345)
  assert.deepEqual(profile.headers, { 'X-Test': 'one' })

  settingsValue = {
    ...settingsValue,
    displayName: 'OAuth updated live',
    streamIdleTimeoutMs: 54321,
    headers: { 'X-Test': 'two' },
  }
  watcher()

  assert.equal(directories.at(-1)[0].displayName, 'OAuth updated live')
  profile = adapter.config.profiles().get(PROVIDER)
  assert.equal(profile.displayName, 'OAuth updated live')
  assert.equal(profile.streamIdleTimeoutMs, 54321)
  assert.deepEqual(profile.headers, { 'X-Test': 'two' })

  settingsCleanup()
  assert.equal(directories.at(-1)[0].displayName, 'Composition base')
  profile = adapter.config.profiles().get(PROVIDER)
  assert.equal(profile.displayName, 'Composition base')
})
