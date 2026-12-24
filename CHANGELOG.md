# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.1.1] - 2026-12-24

### Security

- Runtime dependency `ws` updated to 8.23.4 (GHSA-37g9-w4hg-h9qr: memory exhaustion through unbounded automatic pong replies).

## [1.1.0] - 2026-12-10

### Added

- First version of the Tami4 Edge integration, created from the Gladys JavaScript template.
- Tami4 cloud client: the refresh token is pasted in the configuration, the access token is renewed automatically and the rotated refresh token is kept in `/data`.
- Dispenser device: "Boil water" switch, days before the filter and UV lamp replacements, liters filtered, cloud / unreachable connection badge.
- Scene triggers `replacement_due` and `connection_changed`, scene actions `prepare_drink`, `boil_water` and `refresh_status`, and the `dispenser_status` dashboard widget.
- "Test the connection" button, and the documentation and manifest texts in English, French, German and Spanish.

### Removed

- The template demo devices, weather provider, scene entries and widget.

[Unreleased]: https://github.com/gboulvin/gladys-tami4-edge/compare/v1.1.1...HEAD
[1.1.1]: https://github.com/gboulvin/gladys-tami4-edge/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/gboulvin/gladys-tami4-edge/releases/tag/v1.1.0
