# Security

## Credentials

This package never commits or prints OAuth tokens. By default it stores its dedicated credential at:

- `${DSH_HOME}/llm-chatgpt-oauth/oauth.json`, or
- `~/.dsh/llm-chatgpt-oauth/oauth.json` when `DSH_HOME` is unset.

The file is written with mode `0600`. Treat it like a password. Never attach it, `~/.codex/auth.json`, or terminal output containing authorization codes to an issue.

The optional Codex CLI bootstrap copies the existing ChatGPT OAuth credential into the connector store. A dedicated device-code login (`dsh-llm-chatgpt-auth login`) is recommended for public deployments because it gives the connector an independently managed OAuth grant.

Custom request headers in the `llm-chatgpt-oauth` settings section are marked secret and redacted from settings wire responses, but the file-backed settings provider stores them in plaintext in `settings.yaml`. Never place OAuth access or refresh tokens there.

## Reporting a vulnerability

Please report vulnerabilities privately through the repository's GitHub Security Advisory page. Include reproduction steps without credentials or account identifiers.

## Supported versions

Only the latest release line is supported. The connector currently targets DeepSeek Harness `0.1.0-rc.7`, `@deepseek-ai/dsh-llm-pi-ai` `0.1.0-rc.7`, and pi-ai `0.82.x`.
