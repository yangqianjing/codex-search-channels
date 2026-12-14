# Install and Update

## Prerequisites

- A Codex build with plugin marketplace support.
- Node.js 20 or newer on `PATH`.
- Git access to the GitHub repository. Private repositories use the Git
  credentials already configured for Codex.

## Install from a GitHub repository

Use the repository slug, not a raw `marketplace.json` URL:

```powershell
codex plugin marketplace add yangqianjing/codex-search-channels --ref main
codex plugin list --marketplace search-channels
codex plugin add search-channels@search-channels
```

Restart Codex after installation and start a new conversation so the skill and
MCP server are loaded.

The repository marketplace is defined at:

```text
.agents/plugins/marketplace.json
```

The plugin itself is under:

```text
plugins/search-channels/
```

## Install a pinned release

```powershell
codex plugin marketplace add yangqianjing/codex-search-channels --ref v0.6.0
codex plugin add search-channels@search-channels
```

Pinning a tag protects users from unreviewed changes on `main`.

## Configure keys on Windows

Recommended hidden-input helper when the repository is cloned locally:

```powershell
.\scripts\set-api-key.ps1 -Channel exa
.\scripts\set-api-key.ps1 -Channel exa-service  # optional: Exa usage API
.\scripts\set-api-key.ps1 -Channel keenable
```

Manual user-level environment variables:

```powershell
[Environment]::SetEnvironmentVariable("EXA_API_KEY", "<your-exa-key>", "User")
[Environment]::SetEnvironmentVariable("EXA_SERVICE_KEY", "<your-exa-service-key>", "User")  # optional
[Environment]::SetEnvironmentVariable("KEENABLE_API_KEY", "<your-keenable-key>", "User")
```

Close and reopen Codex completely after changing keys.

Keenable can work without `KEENABLE_API_KEY` through its public endpoint, subject
to shared rate limits. Exa requires `EXA_API_KEY`. A normal Keenable key is
enough for balance and usage. Exa team balance requires the optional
`EXA_SERVICE_KEY` from the Team Management service keys page.

## Make Search Channels the preferred global search

Codex has no single "default MCP search" setting. Global guidance makes the
plugin the preferred search route across sessions.

From a cloned repository:

```powershell
.\scripts\install-global-guidance.ps1
```

Or append [AGENTS.web-search.md](AGENTS.web-search.md) to:

```text
~/.codex/AGENTS.md
```

The rules tell Codex to use both Exa and Keenable by default, honor explicit
single-channel requests, avoid silent substitutions, and report partial channel
failures.

## Verify

Inside Codex, use a new conversation and ask:

```text
用两个渠道搜索 Codex plugin marketplace 文档，并汇总来源
```

Expected behavior:

- The search calls `search_web`.
- `channels` is `["exa", "keenable"]`.
- `channel_mode` is `strict`.
- Results include both channel provenance and source URLs.

### Verify the console and sidebar

After updating the plugin, fully restart Codex. Open **Search Channels** from the
global sidebar: it should launch a full-screen web workspace directly, without
requiring a chat prompt. If it first appears under the sidebar's **More / ⋯**
menu, select it there and use Codex's pin control to keep the Search Channels
icon on the left rail. The plugin can request a global entrypoint, but Codex
controls whether and where that entry is pinned.

You can also use a new Codex conversation and ask:

```text
打开 Search Channels 控制台
```

Expected behavior:

- The plugin exposes a global `open_search_console` entrypoint in Codex.
- Clicking the sidebar entry or calling the tool renders the same Search Channels
  Console through MCP Apps.
- The `EN / 中文` control switches the entire interface between English and
  Simplified Chinese.
- The provider dashboard loads local activity, balances and account usage
  automatically. Switch between local calls and Keenable organization history.
- Local records start after upgrading and cover the last 30 UTC days. Each
  record contains only call metadata. See [SECURITY.md](../SECURITY.md).
- **Manual search** opens the form and session-only query history. **Provider
  details** shows permissions and strategy mappings.
- Key values are never shown in the UI.
- The sidebar icon and plugin logo identify the entry without opening a chat.

The console is a status and search interface, not a key editor. API keys remain
user-level environment variables and must be set before Codex starts. Codex
passes them only to the MCP process; the dashboard receives configured/not
configured status, never the secret value.

CLI checks from the repository:

```powershell
npm run smoke:mcp -- "Codex plugin marketplace"
```

## Update

```powershell
codex plugin marketplace upgrade search-channels
codex plugin add search-channels@search-channels
```

If the marketplace was pinned to a tag, change the ref or add the new release
tag explicitly before reinstalling.

## Uninstall

```powershell
codex plugin remove search-channels@search-channels
codex plugin marketplace remove search-channels
```

Removing the plugin does not remove user-level API key environment variables.

## Troubleshooting

### Marketplace is not found

Check the slug and branch:

```powershell
codex plugin marketplace list
codex plugin marketplace add yangqianjing/codex-search-channels --ref main
```

### Node is not found

Ensure `node --version` prints v20 or newer in the same environment that starts
Codex. Restart Codex after changing `PATH`.

### Exa reports a missing key

Set `EXA_API_KEY` at the Windows user level, then fully restart Codex. Do not
paste the key into chat.

### Keenable intermittently reports `fetch failed`

Keenable's public endpoint can be rate-limited or temporarily unavailable. Use a
configured API key and retry later. When the other channel succeeds, the plugin
returns partial results and reports the failed channel.
