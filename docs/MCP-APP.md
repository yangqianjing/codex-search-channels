# Search Channels Console MCP App

The Search Channels Console is an interactive MCP App dashboard for checking
channel availability, configuring search inputs, running searches, and
inspecting the normalized evidence returned by the plugin.

## Architecture

- `open_search_console` is the render tool and registers a global
  `openai/ui` entrypoint. In supported Codex desktop builds it appears in the
  left sidebar and opens without a preceding chat message.
- The tool and resource metadata request a fullscreen display mode. The same
  tool remains callable from a conversation.
- The host renders the console's HTML resource in an MCP Apps iframe.
- The UI uses the MCP Apps bridge to call the existing `list_search_channels`,
  `get_channel_usage`, `get_search_strategy`, and `search_web` tools. It does
  not use a separate HTTP API or provider-specific client.
- `list_search_channels` supplies availability, authentication mode, and
  key-configured state. `get_channel_usage` reads Keenable balance and 30-day
  organization usage, and explicitly reports when Exa team usage requires an
  `EXA_SERVICE_KEY`. The usage payload includes today and up to seven recent
  UTC daily buckets with search, fetch, select, extract, request, credit, and
  calculated USD spend values. Keenable usage is organization-wide.
  `get_search_strategy` returns the packaged, read-only `SKILL.md` as structured
  text. `search_web` performs all channel routing, deduplication, provenance
  assignment, and error/warning reporting.
- Search results, errors, warnings, and recent searches are displayed together
  so users can inspect the same normalized payload that Codex receives.
- Recent searches are held in memory for the current session only. The UI does
  not persist queries in `localStorage` or another browser storage mechanism.
- The interface detects Chinese browser or host locales and includes an
  in-session `EN / 中文` switch. The language preference is not persisted.

## Security

- API keys stay in the MCP process environment and are never sent to the UI.
- The dashboard shows only whether a key is configured, plus the provider's
  authentication mode. It must not render environment variable values.
- The console does not provide a key editor. Users configure keys through the
  Windows environment helper or user-level environment variables, then restart
  Codex.
- Search queries and filters are sent only to the channels selected for that
  search. They are not written to repository files or persistent UI storage.
- The UI must use the MCP Apps bridge for tool calls and must not introduce a
  second provider transport with different credential handling.

## Host compatibility and fallback

Rendering the console requires an MCP Apps-capable Codex host with support for
OpenAI global UI entrypoints. Current Codex desktop builds expose those
entrypoints as sidebar apps. If the host cannot render MCP Apps or ignores the
global entrypoint, use the normal `open_search_console`,
`list_search_channels`, `get_channel_usage`, `get_search_strategy`, and
`search_web` tool calls from the conversation instead.
The search tools remain independent of the UI, so channel routing and evidence
aggregation do not depend on the console being open.

## Testing

Run repository validation before publishing:

```powershell
npm run check
```

Then verify the UI in an MCP Apps-capable Codex build:

1. Fully restart Codex, then click the **Search Channels** entry in the global
   sidebar and confirm the fullscreen web workspace opens directly. If the app is
   initially under the sidebar's **More / ⋯** menu, select it and use Codex's pin
   control to add its icon to the left rail. Ask
   `打开 Search Channels 控制台` as a fallback and confirm Codex calls
   `open_search_console` when needed.
2. Switch between `EN` and `中文` and confirm labels, placeholders, result
   metadata, errors, warnings, history, and accessibility labels update without
   reloading or losing form values.
3. Confirm Exa and Keenable availability is shown without any key value.
4. Change channels, mode, and strategy; run a search and verify deduplicated
   results, provider provenance, errors, warnings, and result links.
5. Confirm Keenable balance and usage appear when `KEENABLE_API_KEY` is set,
   including today and the last seven UTC days, and that a regular Exa search
   key is reported as lacking Team Management permission rather than as a
   generic failure.
6. Expand **Search strategy / 搜索策略** and confirm the read-only packaged
   `SKILL.md` is shown with its source path and load time.
7. Use refresh and confirm status, usage, strategy availability, and
   configuration data are reloaded.
8. Run more than one search and confirm recent searches appear for the current
   session.
9. Close and reopen the app, then confirm previous queries do not persist.
10. Test a missing Exa key: the UI should report the unavailable/unconfigured
    state without exposing a secret or breaking Keenable.
11. On a host without MCP Apps rendering, verify `list_search_channels`,
    `get_channel_usage`, `get_search_strategy`, and `search_web` still work
    through ordinary MCP tool calls.

For the bundled MCP server, also run:

```powershell
npm run smoke:mcp -- "Codex plugin marketplace"
```

## Local UI preview

```powershell
npm run preview:console
```

Open `http://127.0.0.1:4173/harness` for a mock MCP Apps host that exercises initialization, channel refresh, usage cards, the read-only strategy viewer, a mocked search, and result rendering. Open `http://127.0.0.1:4173/` for the no-host layout preview.
