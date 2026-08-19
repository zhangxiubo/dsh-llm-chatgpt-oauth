import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { FileOAuthCredentialStore, SwitchingOAuthCredentialStore } from '../src/credential-store.js'
import { PROVIDER } from '../src/auth.js'

const first = {
  type: 'oauth',
  access: 'access-one',
  refresh: 'refresh-one',
  expires: 2000000000000,
  accountId: 'account',
}
const second = {
  ...first,
  access: 'access-two',
  refresh: 'refresh-two',
  expires: 2000000010000,
}

test('FileOAuthCredentialStore persists, rotates, lists, and deletes credentials', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-codex-store-'))
  const credentialFile = path.join(directory, 'nested', 'oauth.json')
  const store = new FileOAuthCredentialStore({
    credentialFile,
    bootstrapFromCodexCli: false,
  })

  assert.equal(await store.read(PROVIDER), undefined)
  assert.equal(await store.read('other-provider'), undefined)

  await store.modify(PROVIDER, async () => first)
  assert.deepEqual(await store.read(PROVIDER), first)
  assert.deepEqual(await store.list(), [{ providerId: PROVIDER, type: 'oauth' }])

  const mode = (await fs.stat(credentialFile)).mode & 0o777
  assert.equal(mode, 0o600)

  await store.modify(PROVIDER, async (current) => {
    assert.equal(current.access, 'access-one')
    return second
  })
  assert.deepEqual(await store.read(PROVIDER), second)

  await store.delete(PROVIDER)
  assert.equal(await store.read(PROVIDER), undefined)
  await fs.rm(directory, { recursive: true, force: true })
})

test('SwitchingOAuthCredentialStore delegates later calls to the replacement', async () => {
  const calls = []
  const makeStore = (name) => ({
    async read(providerId) {
      calls.push([name, 'read', providerId])
      return name
    },
    async list() {
      calls.push([name, 'list'])
      return []
    },
    async modify(providerId, fn) {
      calls.push([name, 'modify', providerId])
      return fn(undefined)
    },
    async delete(providerId) {
      calls.push([name, 'delete', providerId])
    },
  })

  const store = new SwitchingOAuthCredentialStore(makeStore('first'))
  assert.equal(await store.read(PROVIDER), 'first')
  store.replace(makeStore('second'))
  assert.equal(await store.read(PROVIDER), 'second')
  await store.list()
  await store.modify(PROVIDER, async () => 'updated')
  await store.delete(PROVIDER)

  assert.deepEqual(calls, [
    ['first', 'read', PROVIDER],
    ['second', 'read', PROVIDER],
    ['second', 'list'],
    ['second', 'modify', PROVIDER],
    ['second', 'delete', PROVIDER],
  ])
  assert.throws(() => store.replace({}), /must implement read/)
})
