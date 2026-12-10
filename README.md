<p align="center"><img src="g4dev/launcher/src/icon.svg" width="96" alt="G4 Home"></p>

# G4 Home

A custom home screen for LG webOS TVs, with Arabic and English support.

[العربية](README.ar.md) · [Downloads](https://github.com/abdulaziz-1-1/G4-Home/releases) · [Installation](docs/INSTALL.md)

## Features

- Favorites, recent apps and connected HDMI devices.
- Remote navigation, Magic Remote pointer and a phone companion.
- Wallpapers, optional family profiles and app-specific picture and sound settings.
- Media playback, subtitles, resume positions and phone uploads.
- Homebrew app catalog, preload controls and local diagnostics.

Version 2.2.1 keeps LG Home's preload as configured, avoids restarting G4 over an app the user just opened and tightens the local API: websites cannot use it, and actions and sensitive reads need the token. See the [changelog](CHANGELOG.md).

## Requirements

- A rooted LG webOS TV with Homebrew Channel and root SSH access.
- Node.js 12+ and WebAppMgr with Chromium 111+.
- At least 100 MB of free developer storage.

The application has been tested on **LG OLED77G46LA**, firmware **43.21.96**, SDK **11.2.0**. The community package passed its installation, update, reboot, rollback and uninstall tests on that TV and remains a **preview**: physical remote presses, other models and firmware versions are untested. See [compatibility](docs/COMPATIBILITY.md).

## Installation

Download the full `g4home-2.2.1.tar.gz` bundle and `SHA256SUMS` from [Releases](https://github.com/abdulaziz-1-1/G4-Home/releases), then follow the [installation guide](docs/INSTALL.md).

The standalone IPK contains the launcher only. The full bundle includes the service, installer and recovery scripts. Keep the phone companion on a trusted local network.

## Development

The UI uses plain JavaScript and CSS; the service uses Node.js. Local tests require Node.js 18+. Packaging uses Python's standard library.

```sh
node tools/qa/preload_boot_sim.js
node --test tools/qa/launcher.test.cjs
python tools/build_release.py 2.2.1
python tools/verify_release.py dist
```

[Architecture](docs/ARCHITECTURE.md) · [Build](docs/BUILD.md) · [Testing](docs/TESTING.md) · [Contributing](CONTRIBUTING.md)

## Documentation

[User guide](docs/USER-GUIDE.md) · [Privacy](docs/PRIVACY.md) · [Security](SECURITY.md)

## License

[PolyForm Noncommercial 1.0.0](LICENSE). Third-party notices are listed in [THIRD-PARTY.md](THIRD-PARTY.md) and [NOTICE.md](NOTICE.md).
