import { PiAiAdapter } from '@deepseek-ai/dsh-llm-pi-ai'
import { createModels } from '@earendil-works/pi-ai'
import { openaiCodexProvider } from '@earendil-works/pi-ai/providers/openai-codex'
import { PROVIDER } from './auth.js'

if (typeof PiAiAdapter.prototype.current !== 'function') {
  throw new Error('Incompatible @deepseek-ai/dsh-llm-pi-ai: PiAiAdapter.current() is unavailable')
}

// PiAiAdapter intentionally creates a store-less Models collection. The
// openai-codex provider is OAuth-only, so this narrow subclass replaces the
// private-by-convention current() construction while reusing all of the
// harness message conversion, streaming, replay, and reasoning behavior.
export class CodexOAuthAdapter extends PiAiAdapter {
  constructor(config, credentials) {
    super(config)
    this.credentials = credentials
  }

  current() {
    const profiles = this.config.profiles()
    if (this.snapshot?.profiles === profiles) return this.snapshot
    const models = createModels({ credentials: this.credentials })
    for (const profile of profiles.values()) models.setProvider(profile.piProvider)
    this.snapshot = { profiles, models }
    return this.snapshot
  }
}

export function createCodexProfile({
  displayName = 'OpenAI Codex (ChatGPT)',
  streamIdleTimeoutMs = 300000,
  headers = {},
} = {}) {
  if (!Number.isFinite(streamIdleTimeoutMs) || streamIdleTimeoutMs <= 0 || streamIdleTimeoutMs > Number.MAX_SAFE_INTEGER) {
    throw new Error('streamIdleTimeoutMs must be a positive finite number no greater than Number.MAX_SAFE_INTEGER')
  }
  return {
    provider: PROVIDER,
    displayName,
    piProvider: openaiCodexProvider(),
    streamIdleTimeoutMs,
    configuredMaxTokens: new Map(),
    headers: { ...headers },
  }
}

export function createCodexAdapter({
  credentials,
  resolveAttachments,
  displayName,
  streamIdleTimeoutMs,
  headers,
  profiles: profilesSource,
} = {}) {
  if (!credentials) throw new Error('createCodexAdapter requires a credential store')

  let profiles
  if (profilesSource === undefined) {
    const profile = createCodexProfile({ displayName, streamIdleTimeoutMs, headers })
    const fixed = new Map([[PROVIDER, profile]])
    profiles = () => fixed
  } else {
    if (typeof profilesSource !== 'function') {
      throw new Error('createCodexAdapter profiles must be a function when supplied')
    }
    profiles = profilesSource
  }

  return new CodexOAuthAdapter(
    {
      profiles,
      resolveApiKey: async () => undefined,
      ...(resolveAttachments ? { resolveAttachments } : {}),
    },
    credentials,
  )
}
