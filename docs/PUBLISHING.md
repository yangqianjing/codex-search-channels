# Publishing to GitHub

## One-time repository setup

Create an empty GitHub repository first. Do not initialize it with a README,
because this workspace already has one.

```powershell
git remote add origin https://github.com/yangqianjing/codex-search-channels.git
git push -u origin main
```

The repository slug used by the documentation, marketplace command, and package metadata is `yangqianjing/codex-search-channels`.

Before pushing, confirm that no real API keys are present:

```powershell
npm run check
git status
```

## Release checklist

1. Update [CHANGELOG.md](../CHANGELOG.md).
2. Bump all package and plugin versions with one command:

   ```powershell
   npm run bump-version -- 0.5.0
   ```

3. Run the full validation suite:

   ```powershell
   npm run check
   # Review and stage the rebuilt plugin before checking for remaining drift.
   git add -- plugins/search-channels/dist/server.mjs plugins/search-channels/ui
   npm run build
   git diff --exit-code -- plugins/search-channels/dist/server.mjs plugins/search-channels/ui
   ```

4. Commit and tag:

   ```powershell
   git add .
   git commit -m "release v0.5.0"
   git tag v0.5.0
   git push origin main
   git push origin v0.5.0
   ```

The `Release` GitHub Actions workflow verifies that the tag matches the package
version, rebuilds the project, packages `plugins/search-channels` as a ZIP,
generates a SHA-256 checksum, and creates a GitHub Release.

## User update flow

After a new release reaches `main` or a new tag is published:

```powershell
codex plugin marketplace upgrade search-channels
codex plugin add search-channels@search-channels
```

Users should restart Codex when the plugin version changes.

## Version sources

`npm run bump-version` updates:

- `package.json`
- `package-lock.json`
- `plugins/search-channels/plugin.json`
- `plugins/search-channels/.codex-plugin/plugin.json`
- `src/version.ts`

Do not change only one manifest. `npm run check` fails when versions drift.

## Repository marketplace

The GitHub repository is itself a Codex marketplace because it contains:

```text
.agents/plugins/marketplace.json
```

The marketplace entry points to:

```text
./plugins/search-channels
```

Do not replace the relative path with an absolute local path. Codex resolves the
path after cloning the repository snapshot.

## GitHub Actions

- `CI` validates every pull request and push to `main`.
- `Release` runs for tags matching `v*` and publishes release assets.

The workflows use the standard `GITHUB_TOKEN`; no API keys are available to pull
requests. Live provider integration tests therefore remain local.
