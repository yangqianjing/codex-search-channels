# Search Channels Console MCP App

The Search Channels Console opens on a provider-management dashboard for Exa and
Keenable status, balances, available provider usage, daily trends, and local
search-call records. Manual search is a separate view, and opening the dashboard
does not issue billable search requests.

## Architecture

- `open_search_console` is the render tool and registers a global
  `openai/ui` entrypoint. In supported Codex desktop builds it appears in the
  left sidebar and opens without a preceding chat message.
- The tool and resource metadata request a fullscreen display mode. The same
  tool remains callable from a conversation.
- The host renders the console's HTML resource in an MCP Apps iframe.
  Edit the template in `ui/search-console.html`, styles in `ui/console.css` and
  browser entry point in `ui/console.js`. `scripts/console.mjs` combines them
  with the browser modules and package version into one HTML resource. Run
  `npm run build` to regenerate `plugins/search-channels/ui/search-console.html`.
  The preview server uses the same renderer on each request.
- The UI uses the MCP Apps bridge to call the existing `list_search_channels`,
  `get_channel_usage`, `get_search_activity`, `get_search_strategy`, and
  `search_web` tools. It does not use a separate HTTP API or provider-specific
  client.
- `list_search_channels` supplies availability, authentication mode, and
  key-configured state. `get_channel_usage` reads Keenable balance and
  organization-wide 30-day UTC usage and reports Exa Team Management permission
  limits. `get_search_activity` returns this plugin installation's 30 UTC days
  of provider-attempt counts, success counts and paginated details. These are
  local plugin calls. Each provider counts separately for one dual-source
  request. Billing uses the provider’s own accounting.
  `get_search_strategy` returns the packaged read-only `SKILL.md`. `search_web`
  performs channel routing, deduplication, provenance assignment, and
  error/warning reporting.
- Daily trend charts compare local provider calls or show Keenable organization's
  daily request counts, with date, provider, status, result and latency details.
  The organization table includes search/fetch/select/extract counts, requests,
  credits, and estimated USD spend. Refresh updates channel status, account
  usage, and local activity without running a search. Manual search, session-only
  query history, and the strategy panel remain available as separate controls.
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
  search. Queries and results are not written to repository files or browser
  storage. Per-call metadata (UTC timestamp, provider, strategy, success, result
  count and latency) is kept for 30 days under
  `CODEX_HOME/search-channels/usage`, or `~/.codex/search-channels/usage` when
  `CODEX_HOME` is unset. Other Codex tools and installations with a different
  data directory do not contribute to the local counts.
- Keenable account history covers every key in its organization. Exa can return
  a team credit balance when
  authorized but cannot show historical per-call or daily account usage. The
  local ledger supplies this plugin's Exa call history.
- The UI must use the MCP Apps bridge for tool calls and must not introduce a
  second provider transport with different credential handling.

## Host compatibility and fallback

Rendering the console requires an MCP Apps-capable Codex host with support for
OpenAI global UI entrypoints. Current Codex desktop builds expose those
entrypoints as sidebar apps. If the host cannot render MCP Apps or ignores the
global entrypoint, use the normal `open_search_console`,
`list_search_channels`, `get_channel_usage`, `get_search_activity`,
`get_search_strategy`, and `search_web` tool calls from the conversation instead.
The search tools remain independent of the UI, so channel routing and evidence
aggregation do not depend on the console being open.

## Testing

Run repository validation before publishing:

```powershell
npm run check
```

Then verify the UI in an MCP Apps-capable Codex build:

1. Fully restart Codex and open **Search Channels**. Verify the provider
   dashboard, Exa and Keenable cards, chart, call table, and manual-search tab.
2. Switch between `EN` and `中文`; verify labels and accessibility names update.
3. Refresh the dashboard and verify it issues no `search_web` requests.
4. Switch between local-plugin activity and Keenable organization usage. Confirm
   their data scopes and UTC date labels are distinct.
5. Use the channel, outcome, and date filters, then verify newest-first
   pagination of local call records.
6. Run a search through each provider. Confirm each attempted provider adds one
   local call, including failed provider attempts, without saving queries.
7. Confirm an Exa search key can be valid for search while team-balance access
   remains unavailable until Exa Team Management permissions are available.
8. Use **Manual search**, open **History**, and verify restore, rerun, and clear.
   Session query history should not persist after closing the app.
9. Open **Provider details** to inspect modes and authentication details, and
   **Search strategy** for the packaged read-only document.
10. In the development harness, test the light/dark, narrow-screen, empty, and
    missing-usage states. The harness data is synthetic and is not production
    usage data.

For the bundled MCP server, also run:

```powershell
npm run smoke:mcp -- "Codex plugin marketplace"
```

## Local UI preview

```powershell
npm run preview:console
```

Open `http://127.0.0.1:4173/harness?theme=dark&lang=zh` for the mock host.
Switch to `theme=light&lang=en` for the English light theme. Add `&noSnapshot`
for fallback initialization, `&missing` for a missing Exa key, `&partial` for a
provider failure, `&empty` for zero search results, `&fresh` for an empty local
ledger, `&unreadable` for a failed activity read or `&noUsage` for missing
account usage. The mock host does not call
providers. Open `http://127.0.0.1:4173/` for the disconnected preview.
