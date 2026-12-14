# Search Channels

Route web searches across Exa and Keenable from Codex. The plugin queries both
channels by default, honors explicit channel choices, keeps strict and preferred
fallback semantics, and returns one deduplicated evidence set with provenance.

## Provider dashboard

Open Search Channels to compare Exa and Keenable availability, local call counts,
success rates, balances and 7/30-day usage trends. **Local plugin** shows calls
from this installation, with filters for provider, status and UTC date.
**Keenable organization** shows requests, credits and estimated USD spend across
all organization keys. Exa can return an authorized team balance, but the plugin
cannot backfill Exa account history. Refreshing does not submit a search.

Choose **Manual search** or press `/` to open the search form. **History** keeps
six recent queries in memory for the current session. **Provider details** and
**Search strategy** explain permissions, modes and routing rules.

## Install from the GitHub marketplace

```powershell
codex plugin marketplace add yangqianjing/codex-search-channels --ref main
codex plugin add search-channels@search-channels
```

Restart Codex after installation.

## Requirements

- Node.js 20 or newer available on `PATH`.
- `EXA_API_KEY` for Exa.
- `EXA_SERVICE_KEY` is optional and only needed for Exa Team Management
  balance.
- `KEENABLE_API_KEY` is recommended. Without it, Keenable uses its public
  endpoint and cannot show balance or usage.

Codex forwards `EXA_API_KEY`, `EXA_SERVICE_KEY`, and `KEENABLE_API_KEY` to the
bundled MCP process through `.mcp.json`. Never store keys in this directory.

## Examples

- `用 Exa 搜索 ...`
- `只用 Keenable ...`
- `两个渠道都搜 ...`
- `优先 Keenable，不行再用 Exa ...`
- `用两个渠道做深度研究，并汇总来源 ...`
- `打开 Search Channels 控制台`

## Tools

- `open_search_console`: open the interactive Search Channels Console MCP App.
- `list_search_channels`: show availability, whether each key is configured,
  provider-specific modes, and limitations.
- `get_channel_usage`: read Keenable balance and 30-day organization usage,
  including today and recent UTC daily queries and spend,
  and Exa team credits when an Exa service key is available.
- `get_search_activity` returns 30 UTC days of local per-provider counts and
  paginated call records.
- `get_search_strategy`: return the packaged search-router `SKILL.md` as
  read-only strategy documentation.
- `search_web`: search selected channels with `strict` or `preferred` behavior,
  domain/date filters, URL deduplication, and provider provenance.

## Privacy

Search queries and filters are sent to the selected search providers. API keys
are read from environment variables and are never exposed as tool output.

The server stores local call metadata in `search-channels/usage` under
`CODEX_HOME` (default `~/.codex`). Each attempted provider adds one record
with UTC time, provider, requested strategy, outcome, result count and latency.
No query, result content or key is logged. The next search prunes expired
files outside the 30-day window.
