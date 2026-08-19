import { validateHeaderName, validateHeaderValue } from 'node:http'
import z from '@deepseek-ai/schemastery'
import { settingsNamespace } from '@deepseek-ai/dsh-settings'

export const SETTINGS_NAMESPACE = settingsNamespace('llm-chatgpt-oauth')
export const DEFAULT_DISPLAY_NAME = 'OpenAI Codex (ChatGPT)'
export const DEFAULT_STREAM_IDLE_TIMEOUT_MS = 300000

const RESERVED_HEADERS = new Set([
  'authorization',
  'connection',
  'content-length',
  'cookie',
  'host',
  'proxy-authorization',
  'transfer-encoding',
  'upgrade',
])

export const Config = z.object({
  displayName: z.string().default(DEFAULT_DISPLAY_NAME),
  streamIdleTimeoutMs: z.number().min(Number.MIN_VALUE).max(Number.MAX_SAFE_INTEGER).default(DEFAULT_STREAM_IDLE_TIMEOUT_MS),
  bootstrapFromCodexCli: z.boolean().default(true),
  codexAuthFile: z.string(),
  credentialFile: z.string(),
  headers: z.dict(z.string()).role('secret').default({}),
})

export function resolveConnectorConfig(value = {}) {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('llm-chatgpt-oauth config must be an object')
  }

  const displayName = value.displayName ?? DEFAULT_DISPLAY_NAME
  if (typeof displayName !== 'string' || displayName.trim().length === 0) {
    throw new Error('displayName must be a non-empty string')
  }

  const streamIdleTimeoutMs = value.streamIdleTimeoutMs ?? DEFAULT_STREAM_IDLE_TIMEOUT_MS
  if (!Number.isFinite(streamIdleTimeoutMs) || streamIdleTimeoutMs <= 0 || streamIdleTimeoutMs > Number.MAX_SAFE_INTEGER) {
    throw new Error('streamIdleTimeoutMs must be a positive finite number no greater than Number.MAX_SAFE_INTEGER')
  }

  const bootstrapFromCodexCli = value.bootstrapFromCodexCli ?? true
  if (typeof bootstrapFromCodexCli !== 'boolean') {
    throw new Error('bootstrapFromCodexCli must be a boolean')
  }

  const optionalPath = (name) => {
    const path = value[name]
    if (path === undefined) return undefined
    if (typeof path !== 'string' || path.length === 0) {
      throw new Error(`${name} must be a non-empty string when supplied`)
    }
    return path
  }

  const headers = value.headers ?? {}
  if (typeof headers !== 'object' || headers === null || Array.isArray(headers)) {
    throw new Error('headers must be a string dictionary')
  }
  for (const [key, headerValue] of Object.entries(headers)) {
    if (key.length === 0 || typeof headerValue !== 'string') {
      throw new Error('headers must be a string dictionary with non-empty keys')
    }
    try {
      validateHeaderName(key)
      validateHeaderValue(key, headerValue)
    } catch (error) {
      throw new Error(`headers contains an invalid HTTP header named ${JSON.stringify(key)}`, { cause: error })
    }
    if (RESERVED_HEADERS.has(key.toLowerCase())) {
      throw new Error(`headers cannot override reserved HTTP header ${JSON.stringify(key)}`)
    }
  }

  const codexAuthFile = optionalPath('codexAuthFile')
  const credentialFile = optionalPath('credentialFile')
  return {
    displayName,
    streamIdleTimeoutMs,
    bootstrapFromCodexCli,
    ...(codexAuthFile === undefined ? {} : { codexAuthFile }),
    ...(credentialFile === undefined ? {} : { credentialFile }),
    headers: { ...headers },
  }
}
