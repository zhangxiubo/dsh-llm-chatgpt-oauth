import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'

test('package declares the dsh bundle contract for one-command install', async () => {
  const pkg = JSON.parse(await fs.readFile(new URL('../package.json', import.meta.url), 'utf8'))
  assert.equal(pkg.private, true, 'GitHub-only distribution must remain protected from npm publish')
  assert.equal(pkg.publishConfig, undefined)
  assert.equal(pkg.scripts.prepublishOnly, 'node scripts/deny-npm-publish.js')
  assert.ok(pkg.files.includes('scripts'))
  assert.equal(pkg.dsh?.bundle?.patch, './cordis.patch.yml')
  assert.equal(pkg.author, 'Xiubo Zhang <zhangxiubo@gmail.com>')
  assert.equal(pkg.repository.url, 'git+https://github.com/zhangxiubo/dsh-llm-chatgpt-oauth.git')
  assert.equal(pkg.homepage, 'https://github.com/zhangxiubo/dsh-llm-chatgpt-oauth#readme')
  assert.equal(pkg.bugs.url, 'https://github.com/zhangxiubo/dsh-llm-chatgpt-oauth/issues')
  assert.equal(pkg.peerDependencies['@deepseek-ai/dsh-llm-pi-ai'], '0.1.0-rc.7')
  assert.equal(pkg.peerDependencies['@earendil-works/pi-ai'], '0.82.1')
  assert.ok(pkg.files.includes('cordis.patch.yml'))
  assert.ok(pkg.files.includes('RELEASING.md'))
  assert.equal(pkg.exports['./cordis.patch.yml'], './cordis.patch.yml')

  const bin = await fs.stat(new URL('../bin/auth.js', import.meta.url))
  assert.notEqual(bin.mode & 0o111, 0, 'auth CLI must remain executable')

  const patch = await fs.readFile(new URL('../cordis.patch.yml', import.meta.url), 'utf8')
  assert.match(patch, /id:\s*llm-chatgpt-oauth/)
  assert.match(patch, /name:\s*dsh-llm-chatgpt-oauth/)
})
