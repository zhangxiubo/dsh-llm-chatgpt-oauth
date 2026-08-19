import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import {
  credentialFromCodexAuth,
  decodeJwtPayload,
  defaultCodexAuthFile,
  defaultCredentialFile,
  loadCodexCliCredential,
} from '../src/auth.js'

function jwt(payload) {
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url')
  return `${encode({ alg: 'none' })}.${encode(payload)}.signature`
}

function fakeAuth(exp = 2000000000) {
  return {
    tokens: {
      access_token: jwt({
        exp,
        'https://api.openai.com/auth': { chatgpt_account_id: 'account-from-claim' },
      }),
      refresh_token: 'refresh-token',
    },
  }
}

test('decodeJwtPayload reads a JWT payload without exposing the token', () => {
  const token = jwt({ exp: 123, hello: 'world' })
  assert.deepEqual(decodeJwtPayload(token), { exp: 123, hello: 'world' })
  assert.equal(decodeJwtPayload('not-a-jwt'), undefined)
})

test('credentialFromCodexAuth maps Codex CLI tokens to pi-ai OAuth shape', () => {
  const credential = credentialFromCodexAuth(fakeAuth())
  assert.equal(credential.type, 'oauth')
  assert.equal(credential.refresh, 'refresh-token')
  assert.equal(credential.expires, 2000000000 * 1000)
  assert.equal(credential.accountId, 'account-from-claim')
})

test('default paths respect DSH_HOME and CODEX_HOME', () => {
  const env = { DSH_HOME: '/dsh', CODEX_HOME: '/codex' }
  assert.equal(defaultCredentialFile({ env, home: '/home/test' }), '/dsh/llm-chatgpt-oauth/oauth.json')
  assert.equal(defaultCodexAuthFile({ env, home: '/home/test' }), '/codex/auth.json')
})

test('loadCodexCliCredential returns undefined for a missing file and reads valid auth', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-codex-auth-'))
  const authFile = path.join(directory, 'auth.json')
  assert.equal(await loadCodexCliCredential({ authFile }), undefined)
  await fs.writeFile(authFile, JSON.stringify(fakeAuth()))
  const credential = await loadCodexCliCredential({ authFile })
  assert.equal(credential.type, 'oauth')
  await fs.rm(directory, { recursive: true, force: true })
})
