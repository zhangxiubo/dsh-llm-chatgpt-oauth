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

const command = process.argv[2] ?? 'status'
const store = new FileOAuthCredentialStore({ bootstrapFromCodexCli: false })

if (command === 'status') {
  const credential = await store.read(PROVIDER)
  if (!credential) {
    console.log(`No dedicated connector credential at ${store.credentialFile}`)
    process.exitCode = 1
  } else {
    const expires = new Date(credential.expires)
    console.log(`Dedicated ChatGPT OAuth credential: present`)
    console.log(`Expires: ${expires.toISOString()}${expires.getTime() <= Date.now() ? ' (refreshes on next request)' : ''}`)
    console.log(`Path: ${store.credentialFile}`)
  }
} else if (command === 'logout') {
  await store.delete(PROVIDER)
  console.log(`Deleted connector credential at ${store.credentialFile}`)
} else if (command === 'login') {
  const controller = new AbortController()
  process.once('SIGINT', () => controller.abort())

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
    if (controller.signal.aborted) {
      console.error('Login cancelled')
      process.exitCode = 130
    } else {
      throw error
    }
  }
} else {
  usage()
  process.exitCode = 2
}
