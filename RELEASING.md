# Releasing on GitHub

This project is distributed from GitHub tags, not the npm registry. `package.json` is marked `private` and its `prepublishOnly` hook intentionally fails so an accidental `npm publish` stops before upload.

Only release from a clean, reviewed `main` branch. The connector relies on a private-by-convention `PiAiAdapter.current()` seam, so dependency upgrades require deliberate compatibility testing rather than an automatic range bump.

## Prerequisites

- Node.js `>=22.19.0` and npm `>=10`
- The canonical GitHub remote and `repository`, `homepage`, and `bugs` package metadata
- Permission to push tags and create releases in the GitHub repository
- A dedicated test OAuth grant for the optional live check

## Release checklist

1. Update `version` in `package.json` and `package-lock.json` without creating a tag:

   ```bash
   npm version <patch|minor|major> --no-git-tag-version
   ```

   Skip this step when preparing the initial `v0.1.0` release and the files already contain `0.1.0`.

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

5. Inspect the package payload used by Git dependency installers:

   ```bash
   npm pack --dry-run
   npm pack --json
   ```

   Confirm that no credential, local path, test fixture, or environment file is present. The generated tarball is only a local inspection artifact and need not be attached to the GitHub release.

6. Commit the release, create an annotated tag, and push both:

   ```bash
   version=$(node -p "require('./package.json').version")
   git add -A
   git commit -m "Release v$version"
   git tag -a "v$version" -m "v$version"
   git push origin main --follow-tags
   ```

7. Create a GitHub release from the new tag using the GitHub UI, or with GitHub CLI:

   ```bash
   version=$(node -p "require('./package.json').version")
   gh release create "v$version" --title "v$version" --notes-from-tag
   ```

8. Verify a fresh tagged DSH install (replace `OWNER`):

   ```bash
   version=$(node -p "require('./package.json').version")
   dsh plugin --profile web add "github:OWNER/dsh-llm-chatgpt-oauth#v$version"
   ```

Never run the live test in public CI or upload OAuth files as release assets.
