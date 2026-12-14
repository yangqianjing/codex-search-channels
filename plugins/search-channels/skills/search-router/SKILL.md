---
name: search-router
description: Search the web through Exa and Keenable together by default, aggregate and extract their evidence, honor explicit channel or search-method requests, and open the Search Channels Console when requested. Use when the user asks to search, look up current information, verify sources, research a topic, specifies Exa, Keenable, fast/realtime search, or deep search, or asks to open, view, or manage the Search Channels dashboard.
---

# Search Router

Use the plugin's `search_web` MCP tool whenever the task needs current web
information. Use `list_search_channels` only when availability is uncertain or
the user asks which search providers are configured.

## Console routing

1. When the user asks to open, show, view, or manage the Search Channels
   dashboard or console, call `open_search_console`.
2. Do not substitute `search_web` for a console request.
3. Run `search_web` after opening the console only when the user separately asks
   for a search in the conversation. The dashboard handles searches initiated
   from its own controls.
4. Use `list_search_channels` for a direct text-only status question when the
   user has not asked to open the dashboard.

## Balance and usage

When the user asks about provider balance, credits, spend, or usage, call
`get_channel_usage` and report only the fields returned by the API. Keenable
supports organization-wide balance and 30-day usage with a normal API key. Exa
team credits require Team Management permission (`EXA_SERVICE_KEY`). The
current integration cannot retrieve historical Exa account usage. Never
invent a balance when a provider cannot expose it, and never print key values.

For local search history, failures or per-provider call counts, use
`get_search_activity`. It reports 30 UTC days of metadata from this installation.
Count each attempted provider separately and distinguish these counts from
organization billing. Never add the two data sources together.

## Default dual-channel behavior

1. Unless the user explicitly restricts the search to one channel, call
   `search_web` with `channels: ["exa", "keenable"]` and
   `channel_mode: "strict"`.
2. Use `strategy: "balanced"` by default. Use `fast` for quick realtime lookups,
   and `deep` for broad, conflicting, or consequential research.
3. Do not omit `channels` during normal search. Explicitly request both channels
   so Exa and Keenable are queried.
4. If exactly one channel is requested, pass that exact channel and use
   `channel_mode: "strict"`.
5. Use `channel_mode: "preferred"` only when the user explicitly says "prefer",
   "first try", "优先", or otherwise permits fallback.

Examples:

- "查一下最新版本文档" -> `channels: ["exa", "keenable"]`,
  `channel_mode: "strict"`, `strategy: "balanced"`
- "用 Exa 搜一下" -> `channels: ["exa"]`, `channel_mode: "strict"`
- "只用 Keenable" -> `channels: ["keenable"]`, `channel_mode: "strict"`
- "优先 Keenable，不行再用 Exa" -> `channels: ["keenable"]`,
  `channel_mode: "preferred"`
- "做一次深度研究" -> `channels: ["exa", "keenable"]`,
  `channel_mode: "strict"`, `strategy: "deep"`

## Aggregate and extract

Treat the returned Exa and Keenable results as one evidence set.

1. Deduplicate by URL and use the `channels` field to identify results found by
   both providers.
2. Extract useful facts, figures, dates, recommendations, and conclusions from
   the returned titles and snippets. Do not dump raw snippets unless the user
   asks for them.
3. Group extracted evidence by topic or claim rather than by provider.
4. Prefer primary and authoritative sources. Treat a URL found by both channels
   as corroborated discovery, not automatically as verified truth.
5. Clearly distinguish:
   - facts supported by both channels;
   - facts found by only one channel;
   - conflicts or meaningfully different interpretations;
   - facts that cannot be verified from the returned snippets.
6. Produce a concise synthesis, then list the supporting URLs with channel
   provenance. Do not claim to have read full pages when only snippets were
   returned.
7. If one channel fails, use the successful channel's results but explicitly
   report which channel failed and that the aggregation is partial.

## Search strategy

- `fast`: use for a quick current fact, latest release, documentation lookup, or
  latency-sensitive request.
- `balanced`: use by default for normal web search and research.
- `deep`: use for broad comparisons, conflicting claims, multi-step research,
  consequential recommendations, or an explicit deep-search request.

Keenable has no native deep mode and maps `deep` to `pro`; mention that
distinction when it matters.

## Query construction

- Describe the evidence or page needed in natural language. Do not stuff keywords.
- For a multi-part question, make multiple focused `search_web` calls rather than
  one vague query.
- Use `include_domains` for authoritative-source requirements.
- Use `exclude_domains` instead of adding negative site operators when possible.
- Convert relative dates such as "last week" into exact dates before searching.
- Use `objective` only when it materially clarifies source quality, constraints,
  or the facts needed. Never include conversation content, personal data,
  secrets, or confidential information.
- Start with `max_results` between 5 and 8. Increase it only when breadth is useful.

## Evidence and citations

- Cite the source URL for factual claims and distinguish sourced facts from your
  own analysis.
- For consequential or disputed claims, require a second independent source when
  possible.
- Report which channels produced the results, especially when comparing Exa and
  Keenable.
- If results are stale, irrelevant, or empty, say so and refine the query instead
  of inventing an answer.

## Errors and keys

- If Exa is unavailable because `EXA_API_KEY` is missing, tell the user the exact
  environment variable name and that Codex must be restarted after setting it.
- Never ask the user to paste an API key into chat.
- Do not replace a strict search with another channel unless the user authorizes it.
- On rate limits, slow down. Do not repeatedly retry the same request.
- If `search_web` reports partial results plus errors, use the results but state
  the partial failure.
