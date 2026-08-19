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
  validateOAuthCredential,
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

test('decodeJwtPayload decodes metadata and rejects malformed payloads', () => {
  const token = jwt({ exp: 123, hello: 'world' })
  assert.deepEqual(decodeJwtPayload(token), { exp: 123, hello: 'world' })
  assert.equal(decodeJwtPayload('not-a-jwt'), undefined)
  assert.equal(decodeJwtPayload('one.invalid-payload.three'), undefined)
  assert.equal(decodeJwtPayload(undefined), undefined)
})

test('credentialFromCodexAuth maps Codex CLI tokens to a sanitized pi-ai OAuth shape', () => {
  const auth = fakeAuth()
  auth.tokens.account_id = 'account-from-file'
  auth.tokens.untrusted = 'discard-me'
  const credential = credentialFromCodexAuth(auth)
  assert.deepEqual(credential, {
    type: 'oauth',
    access: auth.tokens.access_token,
    refresh: 'refresh-token',
    expires: 2000000000 * 1000,
    accountId: 'account-from-file',
  })
})

test('OAuth conversion and validation reject unusable credentials', () => {
  assert.throws(() => credentialFromCodexAuth({}), /access and refresh tokens/)
  assert.throws(() => credentialFromCodexAuth(fakeAuth(0)), /expiration claim/)
  assert.throws(() => credentialFromCodexAuth(fakeAuth(1.5)), /expiration claim/)
  assert.throws(() => credentialFromCodexAuth(fakeAuth(9_000_000_000_000)), /expiration claim/)

  assert.throws(() => validateOAuthCredential({
    type: 'oauth', access: ' ', refresh: 'refresh', expires: 1000,
  }), /Invalid OpenAI Codex OAuth credential/)
  assert.throws(() => validateOAuthCredential({
    type: 'oauth', access: 'access', refresh: 'refresh', expires: -1,
  }), /Invalid OpenAI Codex OAuth credential/)
  assert.throws(() => validateOAuthCredential({
    type: 'oauth', access: 'access', refresh: 'refresh', expires: 1000, accountId: ' ',
  }), /account id/)
})

test('default paths respect DSH_HOME and CODEX_HOME', () => {
  const env = { DSH_HOME: '/dsh', CODEX_HOME: '/codex' }
  assert.equal(defaultCredentialFile({ env, home: '/home/test' }), '/dsh/llm-chatgpt-oauth/oauth.json')
  assert.equal(defaultCodexAuthFile({ env, home: '/home/test' }), '/codex/auth.json')
})

test('loadCodexCliCredential returns undefined for a missing file and reads valid auth', async (t) => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-codex-auth-'))
  t.after(() => fs.rm(directory, { recursive: true, force: true }))
  const authFile = path.join(directory, 'auth.json')
  assert.equal(await loadCodexCliCredential({ authFile }), undefined)
  await fs.writeFile(authFile, JSON.stringify(fakeAuth()))
  const credential = await loadCodexCliCredential({ authFile })
  assert.equal(credential.type, 'oauth')
})

test('loadCodexCliCredential reports unreadable JSON without echoing file contents', async (t) => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-codex-invalid-'))
  t.after(() => fs.rm(directory, { recursive: true, force: true }))
  const authFile = path.join(directory, 'auth.json')
  await fs.writeFile(authFile, '{"access_token":"secret"')
  await assert.rejects(
    loadCodexCliCredential({ authFile }),
    (error) => error.message.includes(authFile) && !error.message.includes('secret'),
  )
})
