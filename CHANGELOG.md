# Changelog

All notable changes are documented here. This project follows semantic
versioning.

## [Unreleased]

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
