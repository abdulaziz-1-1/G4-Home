# Testing

## Local checks

```sh
node tools/qa/preload_boot_sim.js
node --test tools/qa/launcher.test.cjs
python tools/build_release.py 2.2.1
python tools/verify_release.py dist
```

The preload test uses a virtual clock and a stubbed LG service. Launcher tests use synthetic app lists and browser events. Neither test contacts a TV.

## Hardware evidence

The application was tested on an LG OLED77G46LA, firmware 43.21.96, SDK 11.2.0.

| Check | Recorded result |
| --- | --- |
| Home, remote, pointer, settings and favorites | Passed on 2.2.0; walkthrough repeated on 2.2.1 |
| Standby/wake cycles | Six passed |
| Full reboot | 2.2.1: G4 in front within 44 s with no black screen; LG Home not shown or left running; settings and favorites retained |
| Preload policy after reboot | Matched the configured state, including LG Home's own flag (2.2.1) |
| Exact 60-second sync timing on hardware | Not observed; covered by local simulation |
| Rollback to 2.2.0 and upgrade to 2.2.1 | Passed; settings and usage data unchanged |
| Home key with LG Home as the system Home | Opened LG Home without G4 interfering; physical key press itself not automated |
| Loopback API without the token | Actions, screen capture, local files and forced refreshes refused; public images and read-only state allowed |

Six app returns were measured on each version, using YouTube, Netflix and Shahid twice. Median work after return was 554 ms on 2.1.1 and 298 ms on 2.2.0; the first-frame median remained 55 ms on both. A short pause remains. These figures describe one device and workload.

These results cover the application build used on the development TV.

## Community package acceptance

The 2.2.1 community bundle built from this branch was installed on the same TV in two sessions: once in standby and once while the TV
was on and idle. Later documentation changes do not alter the installed files.

| Check | Result |
| --- | --- |
| Compatibility probe | Passed with no warnings |
| Update over an existing installation | Passed: backup created, service restarted, installed files identical to the bundle; settings and pairing token kept |
| Health and smoke checks after each installation | Passed |
| Local API security probes | Passed: requests without the token, from websites and with other host names refused; path traversal refused; token file readable by root only |
| Phone companion over the local network | Pages and data served with the token, refused without it (tested from a computer) |
| Home, remote, pointer, favorites, HDMI, catalog and media pages on the real screen | Passed, except the Media focus behavior listed under known limits |
| Full reboot | G4 in front after 48 s with no black screen; LG Home not shown or left running; files and settings unchanged |
| Rollback with `restore-stable.sh` and the installer backup, then update again | Passed |
| LG Home action and return to G4 | Passed; LG Home closed after the return |
| Uninstall without `--purge` | Passed: stock LG Home in front at once; app, service, boot hooks and service registration removed; data directory and other apps unchanged; Live Plus re-enabled as documented |
| Clean installation with `--set-home` | Passed: the system Home request opens G4; settings, favorites and pairing token kept |

Uninstalling also clears the launcher's browser storage: recently played media, resume positions and cached thumbnails
and artwork. A later installation starts with an empty recent-media list. Settings, favorites, the pairing token, uploads
and wallpapers in the data directory are kept.

### Not tested

- Physical remote presses: the Home button, the Magic Remote pointer by hand and the power button. The tests used the
  system's Home request, pointer events in the page and a full reboot instead.
- A first installation without an existing data directory (default favorites, new pairing token and QR code).
- Pairing a new phone; the companion was tested from a computer with the existing token.
- Standby/wake cycles with the community package (six passed with the application build).
- Physical USB media, scheduled power-off and night volume, and other models or firmware versions.

On another device, verify:

- Compatibility probe, clean install and in-place update.
- Service startup, saved settings and phone pairing.
- Home/Back, pointer, HDMI, catalog and media.
- Standby/wake and a full reboot.
- Stock Home return, rollback and uninstall.

Physical USB media, scheduled controls and other models remain untested. Record the version, model, firmware, steps and results in compatibility reports.
