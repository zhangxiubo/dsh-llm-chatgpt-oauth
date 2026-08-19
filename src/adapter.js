import { PiAiAdapter } from '@deepseek-ai/dsh-llm-pi-ai'
import { createModels } from '@earendil-works/pi-ai'
import { openaiCodexProvider } from '@earendil-works/pi-ai/providers/openai-codex'
import { PROVIDER } from './auth.js'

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
  if (!Number.isFinite(streamIdleTimeoutMs) || streamIdleTimeoutMs <= 0) {
    throw new Error('streamIdleTimeoutMs must be a positive finite number')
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
} = {}) {
  if (!credentials) throw new Error('createCodexAdapter requires a credential store')
  const profile = createCodexProfile({ displayName, streamIdleTimeoutMs, headers })
  const profiles = new Map([[PROVIDER, profile]])
  return new CodexOAuthAdapter(
    {
      profiles: () => profiles,
      resolveApiKey: async () => undefined,
      ...(resolveAttachments ? { resolveAttachments } : {}),
    },
    credentials,
  )
}
