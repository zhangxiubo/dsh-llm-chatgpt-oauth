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
  const registration = ctx.llm.registerAdapter([PROVIDER], adapter)

  installSettingsSection(ctx, SETTINGS_NAMESPACE, Config, config, {
    validate: resolveConnectorConfig,
    setSource(source) {
      current = source
    },
    onChange() {
      const next = resolveConnectorConfig(current())
      if (deepEqualJson(next, resolved)) return

      // Build everything before mutating the live adapter. The profile Map
      // identity invalidates CodexOAuthAdapter.current(), while registration
      // replacement refreshes the LLM registry's captured provider metadata.
      const nextProfiles = profilesOf(next)
      const nextCredentialStore = credentialStoreOf(next)
      const previousProfiles = profiles
      const previousCredentialStore = credentials.replace(nextCredentialStore)
      profiles = nextProfiles

      try {
        registration.replace([PROVIDER])
        directory.replace([directoryEntry(next)])
        resolved = next
      } catch (error) {
        profiles = previousProfiles
        credentials.replace(previousCredentialStore)

        const rollbackErrors = []
        try {
          registration.replace([PROVIDER])
        } catch (rollbackError) {
          rollbackErrors.push(rollbackError)
        }
        try {
          directory.replace([directoryEntry(resolved)])
        } catch (rollbackError) {
          rollbackErrors.push(rollbackError)
        }

        ctx.logger.error('llm-chatgpt-oauth: keeping the previous configuration after a refused update')
        ctx.logger.error(error)
        for (const rollbackError of rollbackErrors) {
          ctx.logger.error('llm-chatgpt-oauth: failed to restore registration metadata after the refused update')
          ctx.logger.error(rollbackError)
        }
      }
    },
  })
}
