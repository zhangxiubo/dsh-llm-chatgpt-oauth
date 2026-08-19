# dsh-llm-chatgpt-oauth

Use a ChatGPT Plus/Pro subscription as a DeepSeek Harness model provider through pi-ai's `openai-codex` OAuth route—without an OpenAI API key.

> This package registers the **OpenAI Codex** model catalog exposed through ChatGPT OAuth. It does not turn the public `api.openai.com` route into subscription access, and it does not scrape browser sessions.

## What it provides

- DeepSeek Harness provider route: `openai-codex`
- ChatGPT OAuth authentication through `chatgpt.com/backend-api`
- No `OPENAI_API_KEY`
- pi-ai's current Codex model catalog (for example `gpt-5.4`, `gpt-5.5`, and compatible `gpt-5.6-*` models)
- Existing Harness message conversion, tool calling, reasoning levels, replay metadata, attachments, and stream translation through `PiAiAdapter`
- Automatic OAuth access-token refresh
- Private, atomic credential persistence
- Optional bootstrap from an existing Codex CLI login
- A dedicated device-code login command

Model availability and usage limits are controlled by the ChatGPT account and may change independently of this connector.

## Requirements

- Node.js `>=22.19.0`
- DeepSeek Harness compatible with `@deepseek-ai/dsh-llm-pi-ai@0.1.0-rc.7`
- `@earendil-works/pi-ai@0.82.x`
- A ChatGPT account with access to OpenAI Codex models

The connector intentionally extends a private-by-convention `PiAiAdapter.current()` construction seam so it can inject pi-ai's OAuth credential store. Compatibility is therefore pinned more tightly than a normal Cordis plugin; test before upgrading Harness or pi-ai.

## Install

Install the package where your DSH profile's Cordis loader can resolve Node packages. For a typical user profile:

```bash
cd "${DSH_HOME:-$HOME/.dsh}/profiles/web"
npm install dsh-llm-chatgpt-oauth
```

Add the connector to that profile's `cordis.patch.yml`:

```yaml
- insert:
    - id: llm-chatgpt-oauth
      name: dsh-llm-chatgpt-oauth
```

If your deployment uses a shared profile module directory, installing or linking the package there is also valid. The important requirement is that `import('dsh-llm-chatgpt-oauth')` resolves from the profile composition.

## Authenticate

### Dedicated OAuth login (recommended)

After installing the package:

```bash
dsh-llm-chatgpt-auth login
```

The command prints an OpenAI device-code URL and code, waits for authorization, and saves a dedicated connector credential. It never prints tokens.

Other commands:

```bash
dsh-llm-chatgpt-auth status
dsh-llm-chatgpt-auth logout
```

The credential is stored at:

```text
${DSH_HOME:-~/.dsh}/llm-chatgpt-oauth/oauth.json
```

### Bootstrap from Codex CLI

By default, when no dedicated credential exists, the connector reads:

```text
${CODEX_HOME:-~/.codex}/auth.json
```

That makes an existing `codex login` immediately usable. Refreshed connector credentials are written to the connector's own file and never overwrite the Codex CLI file.

For independent token lifecycle, use the dedicated login command and disable bootstrap:

```yaml
- insert:
    - id: llm-chatgpt-oauth
      name: dsh-llm-chatgpt-oauth
      config:
        bootstrapFromCodexCli: false
```

## Select the provider

Use the Models page/model picker, or set a default in `${DSH_HOME:-~/.dsh}/settings.yaml`:

```yaml
agent-default-model:
  provider: openai-codex
  model: gpt-5.4
  reasoningEffort: high
```

Restart `dsh web` after changing `cordis.patch.yml`. New agents can then select **OpenAI Codex (ChatGPT)**.

## Optional plugin configuration

```yaml
- insert:
    - id: llm-chatgpt-oauth
      name: dsh-llm-chatgpt-oauth
      config:
        displayName: OpenAI Codex (ChatGPT)
        streamIdleTimeoutMs: 300000
        bootstrapFromCodexCli: true
        # Optional explicit paths:
        # codexAuthFile: /path/to/codex/auth.json
        # credentialFile: /path/to/dsh/oauth.json
        # Optional provider request headers:
        # headers:
        #   X-Custom-Header: value
```

## Architecture

1. The plugin registers one Harness route, `openai-codex`.
2. `CodexOAuthAdapter` subclasses `PiAiAdapter` and builds pi-ai's `Models` collection with an OAuth credential store.
3. The provider comes from pi-ai's `openaiCodexProvider()` and uses `https://chatgpt.com/backend-api`.
4. pi-ai resolves and refreshes the OAuth credential, then supplies the access token to its Codex Responses transport.
5. The inherited `PiAiAdapter` converts Harness messages to pi-ai context and converts streamed pi-ai events back to Harness chunks.

No access or refresh token enters DSH settings, model configuration, logs, or the Git repository.

## Development

```bash
npm install
npm run check
npm test
```

The ordinary test suite never contacts OpenAI and does not require credentials.

Run the opt-in live test only on an authenticated machine:

```bash
RUN_LIVE_CODEX=1 npm run test:live
```

Choose another model with:

```bash
RUN_LIVE_CODEX=1 CODEX_MODEL=gpt-5.5 npm run test:live
```

Inspect the npm artifact before publishing:

```bash
npm pack --dry-run
```

## Publishing

The unscoped npm name `dsh-llm-codex` is already owned by another package. This repository therefore uses the currently available name `dsh-llm-chatgpt-oauth`.

Before the first release, add your GitHub repository URL and author metadata to `package.json`, then:

```bash
git tag v0.1.0
git push origin main --tags
npm login
npm publish
```

## Security and limitations

- Never commit `~/.codex/auth.json` or the connector's `oauth.json`.
- Dedicated device-code login is recommended over importing an existing Codex CLI grant.
- The credential store serializes refreshes inside one process; running several connector processes against the same credential file is not currently supported.
- Provider/model access and subscription accounting are controlled by OpenAI.
- This project depends on pi-ai's OpenAI Codex OAuth provider and the current Harness `PiAiAdapter` implementation; upstream changes may require an update.

See [SECURITY.md](SECURITY.md) for reporting guidance.

## License

MIT
