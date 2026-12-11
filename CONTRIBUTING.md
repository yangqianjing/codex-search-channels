# Contributing

## Development setup

```powershell
npm ci
npm run check
```

`npm run check` runs:

- TypeScript type checking
- Unit tests
- Production bundle generation
- Secret scanning
- Plugin and marketplace manifest validation

The generated file `plugins/search-channels/dist/server.mjs` is committed. Always
commit the rebuilt bundle when changing `src/`.

## Pull requests

- Keep channel routing deterministic.
- Do not silently substitute a provider in `strict` mode.
- Preserve URL and channel provenance in merged results.
- Add or update tests for behavior changes.
- Add user-facing documentation for new options.
- Never include API keys, private queries, or populated `.env` files.

## Versioning

Use semantic versioning:

- Patch: bug fixes and documentation-only plugin changes.
- Minor: backward-compatible tools, options, or behaviors.
- Major: breaking MCP input/output or installation changes.

Run `npm run bump-version -- <version>` rather than editing version fields by
hand. Add a matching `CHANGELOG.md` entry before opening a release pull request.
