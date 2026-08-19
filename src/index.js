import { deepEqualJson, installSettingsSection } from '@deepseek-ai/dsh-settings'
import { createCodexAdapter, createCodexProfile } from './adapter.js'
import { FileOAuthCredentialStore, SwitchingOAuthCredentialStore } from './credential-store.js'
import { PROVIDER } from './auth.js'
import {
  Config,
  SETTINGS_NAMESPACE,
  resolveConnectorConfig,
} from './config.js'

export { PROVIDER } from './auth.js'
export { CodexOAuthAdapter, createCodexAdapter, createCodexProfile } from './adapter.js'
export { FileOAuthCredentialStore, SwitchingOAuthCredentialStore } from './credential-store.js'
export {
  Config,
  DEFAULT_DISPLAY_NAME,
  DEFAULT_STREAM_IDLE_TIMEOUT_MS,
  SETTINGS_NAMESPACE,
  resolveConnectorConfig,
} from './config.js'

export const name = 'llm-chatgpt-oauth'
export const inject = ['llm']

function credentialStoreOf(config) {
  return new FileOAuthCredentialStore({
    credentialFile: config.credentialFile,
    codexAuthFile: config.codexAuthFile,
    bootstrapFromCodexCli: config.bootstrapFromCodexCli,
  })
}

function profilesOf(config) {
  const profile = createCodexProfile({
    displayName: config.displayName,
    streamIdleTimeoutMs: config.streamIdleTimeoutMs,
    headers: config.headers,
  })
  return new Map([[PROVIDER, profile]])
}

function directoryEntry(config) {
  return {
    provider: PROVIDER,
    displayName: config.displayName,
    settingsNs: SETTINGS_NAMESPACE,
    settingsPath: [],
  }
}

export function apply(ctx, config = {}) {
  let current = () => config
  let resolved = resolveConnectorConfig(config)
  let profiles = profilesOf(resolved)
  const credentials = new SwitchingOAuthCredentialStore(credentialStoreOf(resolved))
  const adapter = createCodexAdapter({
    credentials,
    profiles: () => profiles,
    resolveAttachments: () => ctx.get('attachments'),
  })

  const directory = ctx.llm.registerConfigurableProviders([directoryEntry(resolved)])
  ctx.llm.registerAdapter([PROVIDER], adapter)

  installSettingsSection(ctx, SETTINGS_NAMESPACE, Config, config, {
    validate: resolveConnectorConfig,
    setSource(source) {
      current = source
    },
    onChange() {
      const next = resolveConnectorConfig(current())
      if (deepEqualJson(next, resolved)) return

      // The profile Map identity invalidates CodexOAuthAdapter.current(); the
      // stable switching store lets in-flight operations finish while later
      // credential reads use the newly committed paths/bootstrap policy.
      credentials.replace(credentialStoreOf(next))
      profiles = profilesOf(next)
      directory.replace([directoryEntry(next)])
      resolved = next
    },
  })
}
