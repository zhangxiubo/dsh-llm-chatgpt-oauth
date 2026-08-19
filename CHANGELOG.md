# Changelog

All notable changes to this project will be documented here.

## 0.1.0 - 2026-08-19

- Register the `openai-codex` route with the DeepSeek Harness LLM runtime.
- Authenticate through ChatGPT Plus/Pro OAuth without an OpenAI API key.
- Bootstrap from an existing Codex CLI login or create a dedicated device-code credential.
- Persist refreshed OAuth tokens atomically with mode `0600`.
- Expose pi-ai's OpenAI Codex model catalog, reasoning metadata, streaming, tools, replay, and attachments through `PiAiAdapter`.
- Ship as a DSH bundle (`dsh.bundle.patch`) so a GitHub `dsh plugin add` installs and registers the route in one command.
- Mark the package private and add a failing npm prepublish guard; GitHub releases with SHA-pinned installs are the supported distribution channel.
- Declare the provider in DSH's configurable-provider directory so the Models settings page shows it as active.
- Register the `llm-chatgpt-oauth` settings namespace and apply connector option changes live without replacing the active adapter.
- Refresh adapter metadata atomically on live settings changes and roll back refused registry updates.
- Serialize credential operations across settings-driven backing-store swaps and durably persist strict, sanitized OAuth records.
- Validate custom HTTP headers and contain CLI failures without rendering upstream stacks.
- Pin and runtime-guard the private adapter seam against exact tested Harness/pi-ai versions, and enforce source coverage in CI.
