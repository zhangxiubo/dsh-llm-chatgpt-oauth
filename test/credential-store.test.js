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

function jwt(payload) {
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url')
  return `${encode({ alg: 'none' })}.${encode(payload)}.signature`
}

function deferred() {
  let resolve
  const promise = new Promise((done) => { resolve = done })
  return { promise, resolve }
}

test('FileOAuthCredentialStore persists, rotates, lists, and deletes credentials', async (t) => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-codex-store-'))
  t.after(() => fs.rm(directory, { recursive: true, force: true }))
  const credentialFile = path.join(directory, 'nested', 'oauth.json')
  const store = new FileOAuthCredentialStore({
    credentialFile,
    bootstrapFromCodexCli: false,
  })

  assert.equal(await store.read(PROVIDER), undefined)
  assert.equal(await store.read('other-provider'), undefined)
  await assert.rejects(store.modify('other-provider', async () => first), /does not own provider/)

  assert.deepEqual(
    await store.modify(PROVIDER, async () => ({ ...first, ignored: 'discarded' })),
    first,
  )
  assert.deepEqual(await store.read(PROVIDER), first)
  assert.deepEqual(await store.list(), [{ providerId: PROVIDER, type: 'oauth' }])

  const mode = (await fs.stat(credentialFile)).mode & 0o777
  assert.equal(mode, 0o600)
  assert.deepEqual(JSON.parse(await fs.readFile(credentialFile, 'utf8')), first)

  await store.modify(PROVIDER, async (current) => {
    assert.equal(current.access, 'access-one')
    return second
  })
  assert.deepEqual(await store.read(PROVIDER), second)

  await store.delete('other-provider')
  await store.delete(PROVIDER)
  assert.equal(await store.read(PROVIDER), undefined)
})

test('FileOAuthCredentialStore repairs its default credential directory to mode 0700', async (t) => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-codex-private-'))
  const previous = process.env.DSH_HOME
  process.env.DSH_HOME = directory
  t.after(async () => {
    if (previous === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previous
    await fs.rm(directory, { recursive: true, force: true })
  })

  const credentialDirectory = path.join(directory, 'llm-chatgpt-oauth')
  await fs.mkdir(credentialDirectory, { mode: 0o755 })
  const store = new FileOAuthCredentialStore({ bootstrapFromCodexCli: false })
  await store.modify(PROVIDER, async () => first)
  assert.equal((await fs.stat(credentialDirectory)).mode & 0o777, 0o700)
})

test('FileOAuthCredentialStore refuses a symlinked credential directory', async (t) => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-codex-symlink-'))
  t.after(() => fs.rm(directory, { recursive: true, force: true }))
  const target = path.join(directory, 'target')
  const linked = path.join(directory, 'linked')
  await fs.mkdir(target)
  await fs.symlink(target, linked, 'dir')

  const store = new FileOAuthCredentialStore({
    credentialFile: path.join(linked, 'oauth.json'),
    bootstrapFromCodexCli: false,
  })
  await assert.rejects(store.modify(PROVIDER, async () => first), /not a real directory/)
})

test('FileOAuthCredentialStore bootstraps once from a Codex CLI auth file', async (t) => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-codex-bootstrap-'))
  t.after(() => fs.rm(directory, { recursive: true, force: true }))
  const codexAuthFile = path.join(directory, 'codex-auth.json')
  const credentialFile = path.join(directory, 'connector', 'oauth.json')
  await fs.writeFile(codexAuthFile, JSON.stringify({
    tokens: {
      access_token: jwt({ exp: 2_000_000_000, 'https://api.openai.com/auth': { chatgpt_account_id: 'account' } }),
      refresh_token: 'refresh',
    },
  }))

  const store = new FileOAuthCredentialStore({ credentialFile, codexAuthFile })
  const [credential, concurrent] = await Promise.all([
    store.read(PROVIDER),
    store.read(PROVIDER),
  ])
  assert.equal(credential.accountId, 'account')
  assert.deepEqual(concurrent, credential)
  await fs.unlink(codexAuthFile)
  assert.deepEqual(await store.read(PROVIDER), credential)
})

test('FileOAuthCredentialStore rejects malformed persisted data', async (t) => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-codex-corrupt-'))
  t.after(() => fs.rm(directory, { recursive: true, force: true }))
  const credentialFile = path.join(directory, 'oauth.json')
  await fs.writeFile(credentialFile, '{not json')
  const store = new FileOAuthCredentialStore({ credentialFile, bootstrapFromCodexCli: false })
  await assert.rejects(store.read(PROVIDER), /Invalid OAuth credential file/)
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

  const firstStore = makeStore('first')
  const store = new SwitchingOAuthCredentialStore(firstStore)
  assert.equal(await store.read(PROVIDER), 'first')
  assert.equal(store.replace(makeStore('second')), firstStore)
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

test('SwitchingOAuthCredentialStore serializes writes across a backing-store replacement', async () => {
  const started = deferred()
  const release = deferred()
  const events = []
  const makeStore = (name, wait = false) => ({
    async read() {},
    async list() { return [] },
    async delete() {},
    async modify(_providerId, fn) {
      events.push(`${name}:start`)
      if (wait) {
        started.resolve()
        await release.promise
      }
      const value = await fn(undefined)
      events.push(`${name}:end`)
      return value
    },
  })

  const store = new SwitchingOAuthCredentialStore(makeStore('first', true))
  const firstWrite = store.modify(PROVIDER, async () => first)
  await started.promise
  store.replace(makeStore('second'))
  const secondWrite = store.modify(PROVIDER, async () => second)
  await Promise.resolve()
  assert.deepEqual(events, ['first:start'])

  release.resolve()
  await Promise.all([firstWrite, secondWrite])
  assert.deepEqual(events, ['first:start', 'first:end', 'second:start', 'second:end'])
})
