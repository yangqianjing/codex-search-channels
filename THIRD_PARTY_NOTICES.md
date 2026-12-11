# Third-Party Notices

The bundled MCP server is built from this repository and includes code from its
runtime dependencies.

## Direct dependencies

- `@modelcontextprotocol/sdk` - MIT License
  - https://github.com/modelcontextprotocol/typescript-sdk
- `zod` - MIT License
  - https://github.com/colinhacks/zod

The production build preserves legal comments emitted by bundled dependencies at
the end of `plugins/search-channels/dist/server.mjs`. Dependency versions and
integrity hashes are pinned in `package-lock.json`.

If a future dependency uses a different license, update this file and the release
review checklist before publishing a tag.
