import test from 'node:test'
import assert from 'node:assert/strict'
import { redactSecrets } from '@deepseek-ai/dsh-settings'
import {
  Config,
  DEFAULT_DISPLAY_NAME,
  DEFAULT_STREAM_IDLE_TIMEOUT_MS,
  SETTINGS_NAMESPACE,
  resolveConnectorConfig,
} from '../src/config.js'

test('connector config resolves safe non-secret defaults', () => {
  assert.equal(SETTINGS_NAMESPACE, 'llm-chatgpt-oauth')
  assert.deepEqual(resolveConnectorConfig(), {
    displayName: DEFAULT_DISPLAY_NAME,
    streamIdleTimeoutMs: DEFAULT_STREAM_IDLE_TIMEOUT_MS,
    bootstrapFromCodexCli: true,
    headers: {},
  })
})

test('connector config validates display, timeout, paths, bootstrap, and headers', () => {
  const resolved = resolveConnectorConfig({
    displayName: 'Codex OAuth',
    streamIdleTimeoutMs: 1000,
    bootstrapFromCodexCli: false,
    codexAuthFile: '/codex/auth.json',
    credentialFile: '/dsh/oauth.json',
    headers: { 'X-Test': 'value' },
  })
  assert.equal(resolved.displayName, 'Codex OAuth')
  assert.equal(resolved.bootstrapFromCodexCli, false)
  assert.deepEqual(resolved.headers, { 'X-Test': 'value' })

  assert.throws(() => resolveConnectorConfig({ displayName: '   ' }), /displayName/)
  assert.throws(() => resolveConnectorConfig({ streamIdleTimeoutMs: 0 }), /streamIdleTimeoutMs/)
  assert.throws(() => resolveConnectorConfig({ bootstrapFromCodexCli: 'yes' }), /bootstrapFromCodexCli/)
  assert.throws(() => resolveConnectorConfig({ credentialFile: '' }), /credentialFile/)
  assert.throws(() => resolveConnectorConfig({ headers: { Good: 1 } }), /headers/)
  assert.throws(() => resolveConnectorConfig({ headers: { 'Bad Header': 'value' } }), /invalid HTTP header/)
  assert.throws(() => resolveConnectorConfig({ headers: { Good: 'line\r\nbreak' } }), /invalid HTTP header/)
  assert.throws(() => resolveConnectorConfig({ headers: { Authorization: 'Bearer secret' } }), /reserved HTTP header/)
})

test('settings-wire redaction removes custom header values', () => {
  const redacted = redactSecrets(Config, {
    displayName: 'Codex OAuth',
    headers: { Authorization: 'secret' },
  })
  assert.equal(redacted.value.headers, undefined)
  assert.deepEqual(redacted.secrets, [{ path: ['headers'], set: true }])
})
