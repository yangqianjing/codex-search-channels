# Changelog

All notable changes are documented here. This project follows semantic
versioning.

## [Unreleased]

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
