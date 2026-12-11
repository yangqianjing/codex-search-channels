<!-- search-channels:begin -->
## Web Search

- For any task that needs current web information, external facts, sources, or verification, use the `search-channels` MCP tool `search_web`.
- Unless the user explicitly restricts the search to a specific channel, call `search_web` with `channels: ["exa", "keenable"]` and `channel_mode: "strict"` so both channels are queried.
- Use `strategy: "balanced"` by default unless the user explicitly asks for fast/realtime search or deep search.
- If the user names one channel, pass exactly that channel and use `channel_mode: "strict"`.
- Use `channel_mode: "preferred"` only when the user explicitly permits fallback to another channel.
- Do not use Codex built-in web search, shell/curl-based search, or another provider as a silent replacement. If Search Channels is unavailable, state that clearly.
- Aggregate and deduplicate the Exa and Keenable results, preserve which channel supplied each URL, extract the useful facts, note agreements or conflicts, and cite source URLs.
- If one channel fails while the other succeeds, use the successful results but explicitly report the partial failure.
<!-- search-channels:end -->
