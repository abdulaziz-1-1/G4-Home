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

These results cover the application build used on the development TV. The community installer and its release artifacts still need their own hardware acceptance.

## Community package acceptance

On a supported test device, verify:

- Compatibility probe, clean install and in-place update.
- Service startup, saved settings and phone pairing.
- Home/Back, pointer, HDMI, catalog and media.
- Standby/wake and a full reboot.
- Stock Home return, rollback and uninstall.

Physical USB media, scheduled controls and other models remain untested. Record the version, model, firmware, steps and results in compatibility reports.
