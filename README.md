# Search Channels for Codex

A GitHub-distributable Codex plugin for web search with explicit channel and
search-method control. It supports **Exa** and **Keenable**, queries both by
default, preserves provider provenance, deduplicates results, and turns them into
one cited evidence set.

## Features

- **Dual-channel by default:** Exa and Keenable are both queried unless you name
  one channel explicitly.
- **Strict channel routing:** selecting Exa or Keenable never silently switches
  to another provider.
- **Optional fallback:** `preferred` mode is used only when you explicitly allow
  another channel as a fallback.
- **Search strategies:** `fast`, `balanced`, and `deep` map to each provider's
  native modes.
- **Normalized evidence:** results are URL-deduplicated and annotated with
  `channel` and `channels` provenance.
- **Search Channels Console:** an interactive MCP App dashboard for channel
  status, search settings, result provenance, errors, warnings, and session-only
  recent searches.
- **One-command install:** Codex can install directly from this repository's
  marketplace.

## Install from GitHub

Requirements:

- Codex CLI or the Codex desktop app with plugin marketplace support.
- Node.js 20 or newer available on `PATH`.

Install from this repository's GitHub slug:

```powershell
codex plugin marketplace add yangqianjing/codex-search-channels --ref main
codex plugin list --marketplace search-channels
codex plugin add search-channels@search-channels
```

For reproducible installs, pin a release tag:

```powershell
codex plugin marketplace add yangqianjing/codex-search-channels --ref v0.3.0
codex plugin add search-channels@search-channels
```

In the Codex desktop app, choose **Add plugin marketplace** and enter the same
GitHub repository slug. Restart Codex after installation.

The full installation, update, and troubleshooting guide is in
[docs/INSTALL.md](docs/INSTALL.md).

## Configure API keys

Exa requires `EXA_API_KEY`. Keenable can use its public endpoint without a key,
but `KEENABLE_API_KEY` is recommended for normal use.

After cloning the repository on Windows, the hidden-input helper writes to the
current Windows user's environment:

```powershell
.\scripts\set-api-key.ps1 -Channel exa
.\scripts\set-api-key.ps1 -Channel keenable
```

Manual Windows setup:

```powershell
[Environment]::SetEnvironmentVariable("EXA_API_KEY", "<your-exa-key>", "User")
[Environment]::SetEnvironmentVariable("KEENABLE_API_KEY", "<your-keenable-key>", "User")
```

Fully restart Codex after changing environment variables. Keys are read at
runtime and are never committed or returned by the MCP tools.

## Make it the preferred global search

Installing a plugin does not replace Codex's built-in search preference by
itself. The repository includes a global guidance section that tells Codex to
use this plugin first:

```powershell
.\scripts\install-global-guidance.ps1
```

The script updates only the marked `search-channels` section in
`~/.codex/AGENTS.md`, creates a timestamped backup, and is safe to rerun. The raw
snippet is available at [docs/AGENTS.web-search.md](docs/AGENTS.web-search.md).

## Usage

Examples:

```text
用 Exa 搜索 OpenAI Codex 插件开发文档
```

```text
只用 Keenable 实时搜索最近的 Codex 更新
```

```text
两个渠道都搜一下，并告诉我结果是否一致
```

```text
优先 Keenable，没有结果再用 Exa
```

```text
用两个渠道做深度研究，提取事实并附上来源
```

### Open the console

The plugin includes an interactive Search Channels Console rendered by MCP Apps.
Ask Codex:

```text
打开 Search Channels 控制台
```

```text
查看 Search Channels 控制台里的渠道状态
```

Codex opens it with the `open_search_console` MCP tool. The dashboard shows
whether Exa and Keenable are available and whether their environment-based keys
are configured without exposing key values. You can choose channels, channel
mode, and strategy; run searches; inspect deduplicated results and provider
provenance; review errors and warnings; and view recent searches for the current
session only. Maintainer details for the integration are in
[docs/MCP-APP.md](docs/MCP-APP.md).

Normal searches use:

```json
{
  "channels": ["exa", "keenable"],
  "channel_mode": "strict",
  "strategy": "balanced"
}
```

## Channel mapping

| Strategy | Exa mode | Keenable mode |
| --- | --- | --- |
| `fast` | `lite` | `realtime` |
| `balanced` | `auto` | `pro` |
| `deep` | `deep` | `pro` |

Keenable has no native deep mode. A Keenable deep request is reported as mapped
to `pro`.

## Update

Refresh the GitHub marketplace snapshot and reinstall the plugin:

```powershell
codex plugin marketplace upgrade search-channels
codex plugin add search-channels@search-channels
```

Restart Codex after the version changes. Tags such as `v0.3.0` also produce a
downloadable release ZIP and SHA-256 checksum through GitHub Actions.

## Architecture

- **Plugin** packages the installable artifact and presentation metadata.
- **MCP server** performs deterministic channel routing, HTTP requests,
  normalization, deduplication, and error reporting.
- **MCP App console** provides the interactive channel dashboard, search form,
  result viewer, and session-only history.
- **Skill** defines when to search or open the console, how to choose a method,
  and how to aggregate and cite the evidence.
- **Global guidance** makes the plugin the preferred search entry point across
  Codex sessions.

```text
.
├── .agents/plugins/marketplace.json
├── .github/workflows/
├── docs/
├── src/
├── tests/
├── scripts/
├── ui/
│   ├── search-console.html
│   └── console-harness.html
└── plugins/search-channels/
    ├── plugin.json
    ├── mcp.json
    ├── .mcp.json
    ├── .codex-plugin/plugin.json
    ├── dist/server.mjs
    ├── ui/search-console.html
    └── skills/search-router/SKILL.md
```

## Development

```powershell
npm ci
npm run check
npm run smoke:mcp -- "OpenAI Codex plugin marketplace"
```

Preview the MCP App outside Codex:

```powershell
npm run preview:console
# Open http://127.0.0.1:4173/harness for the mock MCP Apps host
```

Direct CLI search:

```powershell
npm run search -- "OpenAI Codex plugin MCP" --channels exa,keenable --strategy balanced
```

`npm run check` runs TypeScript checking, tests, a production build, a secret
scan, and plugin manifest validation. The bundled `dist/server.mjs` is committed
so Git marketplace installs do not require a build step.

## Release

Release steps are documented in [docs/PUBLISHING.md](docs/PUBLISHING.md). In
short:

```powershell
npm run bump-version -- 0.3.1
npm run check
git add .
git commit -m "release v0.3.1"
git tag v0.3.1
git push origin main --tags
```

## Limitations

- Results contain provider snippets; the plugin does not yet fetch full pages.
- Keenable public mode has shared per-IP rate limits.
- Provider scores are not directly comparable. Results are interleaved rather
  than assigned a synthetic cross-provider score.
- Keenable deep search maps to `pro`.

## Security

See [SECURITY.md](SECURITY.md). Never open a public issue containing an API key.
Do not commit a populated `.env` file or paste a key into chat.

## License

MIT. See [LICENSE](LICENSE).
