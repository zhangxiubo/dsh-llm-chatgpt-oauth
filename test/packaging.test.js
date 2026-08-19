import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'

test('package declares the dsh bundle contract for one-command install', async () => {
  const pkg = JSON.parse(await fs.readFile(new URL('../package.json', import.meta.url), 'utf8'))
  assert.equal(pkg.dsh?.bundle?.patch, './cordis.patch.yml')
  assert.ok(pkg.files.includes('cordis.patch.yml'))
  assert.equal(pkg.exports['./cordis.patch.yml'], './cordis.patch.yml')

  const patch = await fs.readFile(new URL('../cordis.patch.yml', import.meta.url), 'utf8')
  assert.match(patch, /id:\s*llm-chatgpt-oauth/)
  assert.match(patch, /name:\s*dsh-llm-chatgpt-oauth/)
})
