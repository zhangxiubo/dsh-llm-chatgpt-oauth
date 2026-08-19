# Releasing

Only publish from a clean, reviewed `main` branch. The connector relies on a private-by-convention `PiAiAdapter.current()` seam, so dependency upgrades require deliberate compatibility testing rather than an automatic range bump.

## Prerequisites

- Node.js `>=22.19.0` and npm `>=10`
- An npm account with publish access to `dsh-llm-chatgpt-oauth`
- The canonical GitHub remote and `repository`, `homepage`, and `bugs` package metadata
- A dedicated test OAuth grant for the optional live check

## Release checklist

1. Update `version` in `package.json` and `package-lock.json` without creating a tag:

   ```bash
   npm version <patch|minor|major> --no-git-tag-version
   ```

2. Move release notes into the matching dated section of `CHANGELOG.md`.
3. Install exactly what the lockfile declares and run the offline suite:

   ```bash
   npm ci
   npm audit --omit=dev
   npm run verify
   ```

4. When Harness, pi-ai, authentication, or streaming behavior changed, run the credentialed live test:

   ```bash
   RUN_LIVE_CODEX=1 npm run test:live
   ```

5. Inspect the publication exactly as npm will see it:

   ```bash
   npm publish --dry-run
   npm pack --json
   ```

   Confirm that no credential, local path, test fixture, or environment file is present.

6. Commit the release, create an annotated tag, and push both:

   ```bash
   git add -A
   git commit -m "Release v$(node -p "require('./package.json').version")"
   git tag -a "v$(node -p "require('./package.json').version")" -m "v$(node -p "require('./package.json').version")"
   git push origin main --follow-tags
   ```

7. Authenticate and publish publicly:

   ```bash
   npm login
   npm publish --access public
   ```

8. Verify registry metadata and perform a fresh DSH install:

   ```bash
   npm view dsh-llm-chatgpt-oauth version dist.integrity
   dsh plugin --profile web add dsh-llm-chatgpt-oauth
   ```

Never run the live test in public CI or upload OAuth files as artifacts.
