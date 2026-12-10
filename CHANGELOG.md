# Changelog

## 2.2.1

- Keep LG Home's preload off when that is the setting: G4 now sets LG's own flag, which LG resets at boot and on every
  LG Home launch. A resident LG Home is closed once G4 is back in front, never while LG Home is in use.
- Do not restart G4 over an app or LG Home that the user opened while a return check was pending.
- Do not lose an LG Home launch made while G4 was closing the previous LG Home instance.
- Keep the details and time of repeated diagnostic events, and send queued events when the page is hidden.
- Refuse loopback requests that carry a website's origin or another host name (DNS rebinding).
- Require the token for every action, and for screen capture, local files and folders, on-demand page fetches and
  forced refreshes. Local photo and video URLs carry the token.

The community package was tested on one TV (install, update, reboot, rollback, uninstall) and remains a preview.
Uninstalling clears recently played media and resume positions; settings and files are kept. See
[Testing](docs/TESTING.md).

## 2.2.0

- Replace per-app background tint with a uniform focus frame.
- Improve app-label contrast, clock spacing and row-edge fading.
- Show AM/PM in the main and ambient clocks when using 12-hour time.
- Show connected-device names and available artwork in HDMI favorites.
- Preserve rows and focus on return when the app list is unchanged.
- Exclude Magic Remote pointer events from key-response metrics and record slow returns.
- Delay boot preload synchronization by 60 seconds and limit it to G4-managed apps.
- Fix renderer memory reporting and the settings version label.

The community package is a preview. A short return pause and occasional background page reloads remain; see [Testing](docs/TESTING.md).

## 2.1.1

- Fix a black screen after waking the TV with the remote.
- Wait for active power state before reopening Home.
- Recover an inactive Home window.

## 2.1.0

- Add app artwork, local diagnostics and performance improvements.

## 2.0.0

- Add installation, in-place updates, recovery and removal tools.
- Generate a separate phone-pairing token for each device.
- Add release bundles with SHA-256 manifests.
- Add community installation tools and public documentation.

## 1.5

- Refine typography and wallpaper previews.
- Improve media browsing and playback progress.

## 1.4

- Add themes, wallpaper choices, app lighting and the glance panel.

## 1.3

- Add optional family profiles, child-app allowlists and profile customization.
- Add media resume and photo backgrounds.

## 1.2

- Add privacy and performance controls and live preload policy.

## 1.1

- Add per-app picture and sound profiles, prayer times and scheduled controls.

## 1.0

- Initial launcher, service, phone companion, media browser and homebrew catalog.
