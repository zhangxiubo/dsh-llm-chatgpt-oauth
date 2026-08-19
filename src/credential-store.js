import fs from 'node:fs/promises'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import {
  PROVIDER,
  defaultCodexAuthFile,
  defaultCredentialFile,
  loadCodexCliCredential,
  validateOAuthCredential,
} from './auth.js'

export class FileOAuthCredentialStore {
  constructor({
    providerId = PROVIDER,
    credentialFile = defaultCredentialFile(),
    codexAuthFile = defaultCodexAuthFile(),
    bootstrapFromCodexCli = true,
  } = {}) {
    this.providerId = providerId
    this.credentialFile = credentialFile
    this.codexAuthFile = codexAuthFile
    this.bootstrapFromCodexCli = bootstrapFromCodexCli
    this.chain = Promise.resolve()
  }

  enqueue(task) {
    const previous = this.chain
    const next = (async () => {
      await previous.catch(() => {})
      return task()
    })()
    this.chain = next.catch(() => {})
    return next
  }

  async read(providerId) {
    if (providerId !== this.providerId) return undefined
    return this.enqueue(async () => {
      const persisted = await this.readPersisted()
      if (persisted) return persisted
      if (!this.bootstrapFromCodexCli) return undefined
      const seed = await loadCodexCliCredential({ authFile: this.codexAuthFile })
      if (seed) await this.save(seed)
      return seed
    })
  }

  async list() {
    const credential = await this.read(this.providerId)
    return credential ? [{ providerId: this.providerId, type: credential.type }] : []
  }

  async modify(providerId, fn) {
    if (providerId !== this.providerId) {
      throw new Error(`Credential store does not own provider ${providerId}`)
    }
    return this.enqueue(async () => {
      let current = await this.readPersisted()
      if (!current && this.bootstrapFromCodexCli) {
        current = await loadCodexCliCredential({ authFile: this.codexAuthFile })
      }
      const next = await fn(current)
      if (next !== undefined) await this.save(next)
      return next ?? current
    })
  }

  async delete(providerId) {
    if (providerId !== this.providerId) return
    return this.enqueue(async () => {
      try {
        await fs.unlink(this.credentialFile)
      } catch (error) {
        if (error?.code !== 'ENOENT') throw error
      }
    })
  }

  async readPersisted() {
    let text
    try {
      text = await fs.readFile(this.credentialFile, 'utf8')
    } catch (error) {
      if (error?.code === 'ENOENT') return undefined
      throw new Error(`Could not read OAuth credential file at ${this.credentialFile}`, { cause: error })
    }

    try {
      return validateOAuthCredential(JSON.parse(text))
    } catch (error) {
      throw new Error(`Invalid OAuth credential file at ${this.credentialFile}`, { cause: error })
    }
  }

  async save(credential) {
    const value = validateOAuthCredential(credential)
    const directory = path.dirname(this.credentialFile)
    const temporary = `${this.credentialFile}.${process.pid}.${randomUUID()}.tmp`
    await fs.mkdir(directory, { recursive: true, mode: 0o700 })
    try {
      await fs.writeFile(temporary, `${JSON.stringify(value)}\n`, { flag: 'wx', mode: 0o600 })
      await fs.chmod(temporary, 0o600)
      await fs.rename(temporary, this.credentialFile)
      await fs.chmod(this.credentialFile, 0o600)
    } catch (error) {
      try {
        await fs.unlink(temporary)
      } catch {}
      throw error
    }
  }
}
