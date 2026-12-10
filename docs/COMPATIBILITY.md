# Compatibility

## Tested hardware

| Model | Firmware | SDK | Application | Community installer |
| --- | --- | --- | --- | --- |
| LG OLED77G46LA | 43.21.96 | 11.2.0 | 2.2.1 tested | 2.2.1 tested: install, update, reboot, rollback, uninstall |
| Other G4 variants | Any | Any | Untested | Untested |
| Other LG webOS models | Any | Any | Untested | Untested |

## Requirements

- Homebrew Channel, root SSH and writable developer storage.
- Node.js 12+ and WebAppMgr with Chromium 111+.
- At least 100 MB free, plus space for media and downloaded wallpapers.

The installer checks the model, firmware, SDK and runtimes. Warnings return exit status 2; resolve them before installing.

## Known limits

- Physical USB playback and scheduled power-off/night-volume behavior still need hardware confirmation.
- Physical remote presses and a first installation without existing data were not part of the community package tests.
- Uninstalling clears recently played media, resume positions and cached thumbnails stored by the launcher. The data
  directory is kept.
- A short pause can remain after returning from an app.
- WebAppMgr may discard the background Home page, requiring a full reload.
- Fast tab navigation can let the Media page take focus after its data loads.
- The UI renders at 1920×1080. Media format and resolution support depend on the TV decoder.
- App catalogs, streaming apps and wallpaper providers can change independently.

For a compatibility report, include the model, firmware, SDK, Node version and results for Home/Back, remote, media and recovery. Remove tokens and personal data from attachments.
