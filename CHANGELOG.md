# Changelog

All notable changes are documented here. This project follows semantic
versioning.

## [Unreleased]

## [0.6.0] - 2026-12-14

### Added

- Open Search Channels on a provider dashboard with Exa and Keenable status,
  local call counts, success rates, balances and 7/30-day usage charts.
- Browse paginated plugin calls by provider and outcome with `get_search_activity`.
  The server keeps 30 UTC days of call metadata without queries or results.
- Inspect Keenable organization requests, credits and estimated spend by day
  separately from this installation's calls.

### Changed

- Moved manual search and its in-memory query history to a separate view.
  Opening the dashboard reads usage and never submits a search.

## [0.5.0] - 2026-12-14

### Changed

- Rebuilt the console around the search field. Channel selection, search depth
  and filters are together, with results directly below the compact search form.
- Moved history, channel usage and read-only search rules into side panels.
  Balance and daily activity now load when the usage panel first opens, even
  when the host sent an initial channel snapshot.
- Split the console into HTML, CSS and browser modules. The preview and the
  plugin use the same build function to produce one self-contained MCP App.

### Added

- Bilingual example queries, source filtering for merged results, expandable
  snippets, a seven-day usage chart and keyboard controls for search and panels.
- Form validation for conflicting dates and excess domains, with automated tests
  for request mapping, provenance filters, result links and host responses.

## [0.4.2] - 2026-12-12

### Added

- A read-only search strategy viewer in the console that loads the packaged
  search-router `SKILL.md` through the new `get_search_strategy` MCP tool.
- Today and last-seven-day Keenable usage cards with UTC dates, query and
  request counts, credits, calculated USD spend, and refresh time.
- Regression checks for the packaged strategy document, strategy panel, daily
  usage fields, and MCP smoke test.

### Changed

- Keenable balance and usage documentation now explicitly describes UTC daily
  buckets and organization-wide totals.
- The console now distinguishes balance, 30-day totals, today, recent daily
  rows, and refresh time.
- Routing guidance, strategy timestamps, and language-switch updates now remain
  localized throughout the console.

## [0.4.1] - 2026-12-12

### Added

- Keenable balance and 30-day organization usage in the console through the
  official Billing and Usage APIs.
- Best-effort Exa team credits support through `EXA_SERVICE_KEY`, with a clear
  permission state when only a regular search key is available.
- The `get_channel_usage` MCP tool with secret-safe structured output.
- Regression coverage for the usage tool and MCP App bridge.

### Changed

- Reworked the console typography, color system, spacing, cards, controls, and
  status presentation for a clearer, higher-contrast Windows WebView rendering.
- Removed backdrop blur and overly small synthetic font weights that caused
  text softness in the desktop host.
- Added optional `EXA_SERVICE_KEY` forwarding to the plugin MCP environment and
  documented how to configure it.

### Fixed

- Keenable usage totals are explicitly labelled as organization-wide so users
  do not mistake them for a single-key quota.
- Exa usage no longer appears as a generic failure when the search key lacks
  Team Management permission.

## [0.4.0] - 2026-12-12

### Added

- A global Codex sidebar entrypoint for Search Channels. The MCP App now opens
  fullscreen from the left navigation without requiring a conversation prompt.
- Light and dark plugin icons plus sidebar presentation metadata.
- English and Simplified Chinese interface switching, including localized
  labels, placeholders, status messages, result metadata, history, errors,
  warnings, and accessibility attributes.
- Validation for global entrypoint metadata, fullscreen display mode, icons,
  and bilingual UI assets.

### Changed

- `open_search_console` now advertises both conversation and sidebar access.
- The MCP App resource requests fullscreen display in supported Codex hosts.
- Installation and MCP App documentation now cover sidebar verification and
  language switching.

## [0.3.0] - 2026-12-11

### Added

- Search Channels Console, an interactive MCP App dashboard for channel
  availability, environment-based key status, search controls, deduplicated
  results, provider provenance, errors, warnings, and session-only recent
  searches.
- The `open_search_console` MCP tool for opening the dashboard from Codex.
- Console refresh and direct search actions, plus session-only recent-search
  history that is cleared when the app session ends.
- Maintainer architecture, security, and testing notes for the MCP App console.

### Changed

- The search-router skill now routes dashboard and console requests to
  `open_search_console` without changing the existing dual-channel aggregation
  rules.
- Installation and plugin documentation now cover console verification,
  environment-based key handling, and the UI privacy boundary.

## [0.2.0] - 2026-12-11

### Added

- GitHub repository marketplace layout for direct Codex installation.
- GitHub Actions validation and tagged release packaging.
- Version synchronization and release-tag verification scripts.
- Automated secret scanning.
- CI checks that the committed MCP bundle is current.
- Optional global `AGENTS.md` guidance installer.
- Installation, publishing, security, and contribution documentation.

### Changed

- The MCP server now defaults to both Exa and Keenable when `channels` is omitted.
- The repository marketplace is now named `search-channels`.
- `list_search_channels` reports `default_channels` instead of `default_channel`.
- Production builds retain third-party legal comments.

### Security

- Release checks fail when a release tag does not match the plugin version.
- Documentation and helpers never require keys to be stored in the repository.

## [0.1.1] - 2026-12-11

- Added strict and preferred multi-channel routing.
- Added Exa and Keenable adapters.
- Added result deduplication, provenance, and partial-failure reporting.
- Added the `search-router` skill and bundled MCP server.
