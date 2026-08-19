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
    this.protectDirectory = credentialFile === defaultCredentialFile()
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
      if (next === undefined) return current
      const validated = validateOAuthCredential(next)
      await this.save(validated)
      return validated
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
    const directoryInfo = await fs.lstat(directory)
    if (!directoryInfo.isDirectory()) {
      throw new Error(`OAuth credential directory is not a real directory: ${directory}`)
    }
    // Repair the package-owned default directory, but never chmod an arbitrary
    // administrator-supplied credentialFile parent.
    if (this.protectDirectory) await fs.chmod(directory, 0o700)

    let handle
    try {
      handle = await fs.open(temporary, 'wx', 0o600)
      await handle.writeFile(`${JSON.stringify(value)}\n`, 'utf8')
      await handle.chmod(0o600)
      await handle.sync()
      await handle.close()
      handle = undefined
      // rename preserves the temporary file's 0600 mode and atomically swaps
      // the complete credential into place without following a target symlink.
      await fs.rename(temporary, this.credentialFile)
    } catch (error) {
      try {
        await handle?.close()
      } catch {}
      try {
        await fs.unlink(temporary)
      } catch {}
      throw error
    }
  }
}

// Keep one credential-store identity and one process-local serialization chain
// inside pi-ai while allowing committed settings to select a new backing store.
// Calls made before a replacement finish against the old store; later calls use
// the new store, but they cannot overlap an earlier refresh/write.
export class SwitchingOAuthCredentialStore {
  constructor(store) {
    this.chain = Promise.resolve()
    this.replace(store)
  }

  replace(store) {
    for (const method of ['read', 'list', 'modify', 'delete']) {
      if (typeof store?.[method] !== 'function') {
        throw new Error(`OAuth credential store must implement ${method}()`)
      }
    }
    const previous = this.store
    this.store = store
    return previous
  }

  enqueue(store, task) {
    const previous = this.chain
    const next = (async () => {
      await previous.catch(() => {})
      return task(store)
    })()
    this.chain = next.catch(() => {})
    return next
  }

  read(providerId) {
    return this.enqueue(this.store, (store) => store.read(providerId))
  }

  list() {
    return this.enqueue(this.store, (store) => store.list())
  }

  modify(providerId, fn) {
    return this.enqueue(this.store, (store) => store.modify(providerId, fn))
  }

  delete(providerId) {
    return this.enqueue(this.store, (store) => store.delete(providerId))
  }
}
