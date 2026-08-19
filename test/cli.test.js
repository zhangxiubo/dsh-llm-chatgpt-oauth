import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const cli = fileURLToPath(new URL('../bin/auth.js', import.meta.url))

function run(args, dshHome) {
  return spawnSync(process.execPath, [cli, ...args], {
    encoding: 'utf8',
    env: { ...process.env, DSH_HOME: dshHome },
    timeout: 15000,
  })
}

async function temporaryHome(t) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-codex-cli-'))
  t.after(() => fs.rm(directory, { recursive: true, force: true }))
  return directory
}

test('auth CLI prints help and rejects unknown commands without a stack trace', async (t) => {
  const home = await temporaryHome(t)
  const help = run(['--help'], home)
  assert.equal(help.status, 0)
  assert.match(help.stdout, /Usage: dsh-llm-chatgpt-auth/)
  assert.equal(help.stderr, '')

  const unknown = run(['unknown'], home)
  assert.equal(unknown.status, 2)
  assert.match(unknown.stderr, /Unknown command: unknown/)
  assert.doesNotMatch(unknown.stderr, /\n\s+at /)
})

test('auth CLI status and logout do not expose credential values', async (t) => {
  const home = await temporaryHome(t)
  const credentialFile = path.join(home, 'llm-chatgpt-oauth', 'oauth.json')

  const missing = run(['status'], home)
  assert.equal(missing.status, 1)
  assert.match(missing.stdout, /No dedicated connector credential/)

  await fs.mkdir(path.dirname(credentialFile), { recursive: true })
  await fs.writeFile(credentialFile, JSON.stringify({
    type: 'oauth',
    access: 'access-must-not-print',
    refresh: 'refresh-must-not-print',
    expires: 2_000_000_000_000,
    accountId: 'account-must-not-print',
  }))
  const status = run(['status'], home)
  assert.equal(status.status, 0)
  assert.match(status.stdout, /Dedicated ChatGPT OAuth credential: present/)
  assert.match(status.stdout, /Expires:/)
  assert.doesNotMatch(status.stdout + status.stderr, /must-not-print/)

  const logout = run(['logout'], home)
  assert.equal(logout.status, 0)
  await assert.rejects(fs.access(credentialFile), { code: 'ENOENT' })
})

test('auth CLI contains malformed-credential failures to one sanitized line', async (t) => {
  const home = await temporaryHome(t)
  const credentialFile = path.join(home, 'llm-chatgpt-oauth', 'oauth.json')
  await fs.mkdir(path.dirname(credentialFile), { recursive: true })
  await fs.writeFile(credentialFile, '{"access":"secret-value"')

  const result = run(['status'], home)
  assert.equal(result.status, 1)
  assert.match(result.stderr, /^Authentication failed: Invalid OAuth credential file at /)
  assert.doesNotMatch(result.stderr, /secret-value|\n\s+at /)
})
