#!/usr/bin/env node

import { createModels } from '@earendil-works/pi-ai'
import { openaiCodexProvider } from '@earendil-works/pi-ai/providers/openai-codex'
import { FileOAuthCredentialStore } from '../src/credential-store.js'
import { PROVIDER } from '../src/auth.js'

function usage() {
  console.log(`Usage: dsh-llm-chatgpt-auth <login|status|logout>

  login   Create a dedicated ChatGPT OAuth credential using device-code login
  status  Show whether a dedicated credential exists (tokens are never printed)
  logout  Delete the dedicated connector credential
`)
}

function errorMessage(error) {
  if (error instanceof Error && error.message.length > 0) return error.message
  return 'Unknown authentication error'
}

async function main(argv = process.argv.slice(2)) {
  const [command = 'status', ...extra] = argv
  if (command === '--help' || command === '-h' || command === 'help') {
    usage()
    return
  }
  if (extra.length > 0 || !['login', 'status', 'logout'].includes(command)) {
    if (!['login', 'status', 'logout'].includes(command)) {
      console.error(`Unknown command: ${command}`)
    } else {
      console.error(`Unexpected argument: ${extra[0]}`)
    }
    usage()
    process.exitCode = 2
    return
  }

  const store = new FileOAuthCredentialStore({ bootstrapFromCodexCli: false })
  if (command === 'status') {
    const credential = await store.read(PROVIDER)
    if (!credential) {
      console.log(`No dedicated connector credential at ${store.credentialFile}`)
      process.exitCode = 1
      return
    }

    const expires = new Date(credential.expires)
    console.log('Dedicated ChatGPT OAuth credential: present')
    console.log(`Expires: ${expires.toISOString()}${expires.getTime() <= Date.now() ? ' (refreshes on next request)' : ''}`)
    console.log(`Path: ${store.credentialFile}`)
    return
  }

  if (command === 'logout') {
    await store.delete(PROVIDER)
    console.log(`Deleted connector credential at ${store.credentialFile}`)
    return
  }

  const controller = new AbortController()
  let cancelledExitCode = 130
  const cancelWith = (exitCode) => {
    cancelledExitCode = exitCode
    controller.abort()
  }
  const onSigint = () => cancelWith(130)
  const onSigterm = () => cancelWith(143)
  process.once('SIGINT', onSigint)
  process.once('SIGTERM', onSigterm)

  const models = createModels({ credentials: store })
  models.setProvider(openaiCodexProvider())
  const interaction = {
    signal: controller.signal,
    async prompt(request) {
      if (request.type === 'select') {
        const device = request.options?.find((option) => option.id === 'device_code')
        if (!device) throw new Error('OpenAI Codex OAuth did not offer device-code login')
        return device.id
      }
      throw new Error(`Unexpected OAuth prompt type: ${request.type}`)
    },
    notify(event) {
      if (event.type === 'device_code') {
        console.log(`Open ${event.verificationUri}`)
        console.log(`Enter code: ${event.userCode}`)
        console.log('Waiting for authorization...')
      } else if (event.type === 'auth_url') {
        console.log(`Open ${event.url}`)
      }
    },
  }

  try {
    await models.login(PROVIDER, 'oauth', interaction)
    console.log(`Login complete. Credential saved to ${store.credentialFile}`)
  } catch (error) {
    if (!controller.signal.aborted) throw error
    console.error('Login cancelled')
    process.exitCode = cancelledExitCode
  } finally {
    process.removeListener('SIGINT', onSigint)
    process.removeListener('SIGTERM', onSigterm)
  }
}

try {
  await main()
} catch (error) {
  // Avoid Node's uncaught-exception stack/cause rendering: upstream failures
  // may carry token-adjacent request context even though this CLI never logs it.
  console.error(`Authentication failed: ${errorMessage(error)}`)
  process.exitCode = 1
}
