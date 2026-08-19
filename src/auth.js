import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { Buffer } from 'node:buffer'

export const PROVIDER = 'openai-codex'

export function decodeJwtPayload(token) {
  if (typeof token !== 'string') return undefined
  const parts = token.split('.')
  if (parts.length !== 3) return undefined
  try {
    return JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'))
  } catch {
    return undefined
  }
}

export function credentialFromCodexAuth(auth) {
  const tokens = auth?.tokens
  if (!tokens?.access_token || !tokens?.refresh_token) {
    throw new Error('Codex auth does not contain ChatGPT OAuth access and refresh tokens')
  }

  const payload = decodeJwtPayload(tokens.access_token)
  if (!Number.isFinite(payload?.exp)) {
    throw new Error('Codex ChatGPT access token has no usable expiration claim')
  }

  const accountClaim = payload?.['https://api.openai.com/auth']
  const accountId = tokens.account_id ?? accountClaim?.chatgpt_account_id

  return validateOAuthCredential({
    type: 'oauth',
    access: tokens.access_token,
    refresh: tokens.refresh_token,
    expires: payload.exp * 1000,
    ...(typeof accountId === 'string' && accountId.length > 0 ? { accountId } : {}),
  })
}

export function validateOAuthCredential(value) {
  if (
    value?.type !== 'oauth' ||
    typeof value.access !== 'string' ||
    value.access.length === 0 ||
    typeof value.refresh !== 'string' ||
    value.refresh.length === 0 ||
    !Number.isFinite(value.expires)
  ) {
    throw new Error('Invalid OpenAI Codex OAuth credential')
  }
  if (value.accountId !== undefined && typeof value.accountId !== 'string') {
    throw new Error('Invalid OpenAI Codex OAuth account id')
  }
  return value
}

export function defaultCodexAuthFile({ env = process.env, home = os.homedir() } = {}) {
  const root = env.CODEX_HOME || path.join(home, '.codex')
  return path.join(root, 'auth.json')
}

export function defaultCredentialFile({ env = process.env, home = os.homedir() } = {}) {
  const root = env.DSH_HOME || path.join(home, '.dsh')
  return path.join(root, 'llm-chatgpt-oauth', 'oauth.json')
}

export async function loadCodexCliCredential({ authFile = defaultCodexAuthFile() } = {}) {
  let text
  try {
    text = await fs.readFile(authFile, 'utf8')
  } catch (error) {
    if (error?.code === 'ENOENT') return undefined
    throw new Error(`Could not read Codex auth file at ${authFile}`, { cause: error })
  }

  let auth
  try {
    auth = JSON.parse(text)
  } catch (error) {
    throw new Error(`Could not parse Codex auth file at ${authFile}`, { cause: error })
  }
  return credentialFromCodexAuth(auth)
}
