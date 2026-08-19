import { createCodexAdapter } from './adapter.js'
import { FileOAuthCredentialStore } from './credential-store.js'
import { PROVIDER } from './auth.js'

export { PROVIDER } from './auth.js'
export { CodexOAuthAdapter, createCodexAdapter, createCodexProfile } from './adapter.js'
export { FileOAuthCredentialStore } from './credential-store.js'

export const name = 'llm-chatgpt-oauth'
export const inject = ['llm']

export function apply(ctx, config = {}) {
  const credentials = new FileOAuthCredentialStore({
    credentialFile: config.credentialFile,
    codexAuthFile: config.codexAuthFile,
    bootstrapFromCodexCli: config.bootstrapFromCodexCli !== false,
  })
  const adapter = createCodexAdapter({
    credentials,
    displayName: config.displayName,
    streamIdleTimeoutMs: config.streamIdleTimeoutMs,
    headers: config.headers,
    resolveAttachments: () => ctx.get('attachments'),
  })
  ctx.llm.registerAdapter([PROVIDER], adapter)
}
