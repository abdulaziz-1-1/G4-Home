<p align="center"><img src="g4dev/launcher/src/icon.svg" width="100" alt="G4 Home logo"></p>

<h1 align="center">LG TV · G4 Home</h1>

<p align="center">A local-first home experience for compatible LG webOS televisions.</p>
<p align="center">
  <a href="README.ar.md">العربية</a> ·
  <a href="https://github.com/abdulaziz-1-1/G4-Home/releases/tag/v2.1.1">Downloads</a> ·
  <a href="docs/INSTALL.md">Installation</a> ·
  <a href="docs/COMPATIBILITY.md">Compatibility</a> ·
  <a href="docs/BUILD.md">Build from source</a>
</p>

**G4 Home** brings a remote-friendly launcher, a phone companion, media playback, family profiles and system controls together in one interface. Arabic (RTL) and English are supported. The stock LG interface remains available.

G4 Home 2.1.1 includes the wake-from-standby black-screen fix, the original app icons, and local diagnostics. The original build was tested on the OLED G4 listed below. This community package has been checked locally and is awaiting an on-device acceptance test.

## Features

| Area | What is included |
| --- | --- |
| Home | Favorites, recent apps, connected HDMI devices, quick controls, clock, weather and next prayer |
| Appearance | App-aware color, static and animated themes, credited wallpaper collections, personal photos |
| Navigation | Direction keys, Magic Remote pointer and wheel, long-press options, favorite reordering |
| Media | Phone uploads, local media browser, resume position, photo slideshow, supported video and subtitle playback |
| Phone companion | Browser-based remote, touchpad, text input, send files or links, screen snapshots |
| Family | Optional profiles, separate favorites and appearance, child-app allowlist and volume cap |
| Homebrew catalog | Browse, install, update and remove packages; local IPK support |
| Automation | Per-app picture and sound profiles, prayer-time display, scheduled power-off and night volume cap |
| Privacy and performance | Configurable ad/tracking controls, preload management, memory and system information |

Features depend on the device and installed apps. Family controls are convenience features, not a substitute for device-level parental controls.

## Compatibility

| Device | Firmware / SDK | Status |
| --- | --- | --- |
| LG OLED G4 OLED77G46LA | 43.21.96 / 11.2.0 | Original v2.1.1 tested |
| Other G4 variants or firmware versions | Any | Not yet verified |
| Other LG webOS series | Any | Not yet verified |

**Requires an already-rooted TV with Homebrew Channel and working root SSH.** This project does not provide rooting software. Do not install it on an unsupported device merely because it has webOS.

See the [compatibility matrix](docs/COMPATIBILITY.md) and [installation guide](docs/INSTALL.md) before downloading.

## Get started

1. Read the requirements and backup guidance in [Installation](docs/INSTALL.md).
2. Obtain the full release bundle and its SHA-256 manifest from a trusted release, or [build them locally](docs/BUILD.md).
3. Run the installer with the compatibility-only option first. Do not override warnings on an unverified model.
4. Install only after the checks pass. Making G4 Home the default Home app is an explicit option.
5. Open Settings → Remote & Phone to pair a phone on the same trusted home network.

The standalone IPK contains the launcher; it is **not** the complete installation. The full bundle supplies the backend and registration files.

## Documentation

| Guide | Description |
| --- | --- |
| [Installation & recovery](docs/INSTALL.md) | Requirements, checks, installation, update and removal |
| [User guide](docs/USER-GUIDE.md) | Everyday operation, media, profiles and customization |
| [Compatibility](docs/COMPATIBILITY.md) | Verified hardware, constraints and untested functions |
| [Architecture](docs/ARCHITECTURE.md) | Components, data, networking and boot integration |
| [Build](docs/BUILD.md) | Local package build and integrity verification |
| [Testing](docs/TESTING.md) | Original test results and release acceptance checklist |
| [Privacy](docs/PRIVACY.md) | Local data, external services and LAN restrictions |
| [Changelog](CHANGELOG.md) | Release history |
| [Contributing](CONTRIBUTING.md) | Issues, patches and hardware testing |

## Scope of this distribution

The community edition includes the launcher, service, installation and recovery tools, source and documentation. Personal device captures, private development history, credentials, rooting payloads and the separate VPN project are not included. This is an independent community project, not an LG product.

## License

Copyright © 2026 [abdulaziz-1-1](https://github.com/abdulaziz-1-1).

The original project is available under the [PolyForm Noncommercial License 1.0.0](LICENSE), to the extent of the rights held by the project owner. Permitted noncommercial use, changes and redistribution must preserve the required notice. Commercial uses not permitted by the license require separate permission.

Third-party components retain their own terms: [THIRD-PARTY.md](THIRD-PARTY.md) and [NOTICE.md](NOTICE.md). This is a source-available project, not an OSI-approved open-source license.
