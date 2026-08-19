# Changelog

All notable changes to this project will be documented here.

## 0.1.0 - 2026-08-19

- Register the `openai-codex` route with the DeepSeek Harness LLM runtime.
- Authenticate through ChatGPT Plus/Pro OAuth without an OpenAI API key.
- Bootstrap from an existing Codex CLI login or create a dedicated device-code credential.
- Persist refreshed OAuth tokens atomically with mode `0600`.
- Expose pi-ai's OpenAI Codex model catalog, reasoning metadata, streaming, tools, replay, and attachments through `PiAiAdapter`.
- Ship as a DSH bundle (`dsh.bundle.patch`) so `dsh plugin add` installs and registers the route in one command.
