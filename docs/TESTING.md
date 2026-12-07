# Testing

## Local checks

```sh
node tools/qa/preload_boot_sim.js
node --test tools/qa/launcher.test.cjs
python tools/build_release.py 2.2.0
python tools/verify_release.py dist
```

The preload test uses a virtual clock and a stubbed LG service. Launcher tests use synthetic app lists and browser events. Neither test contacts a TV.

## Hardware evidence

The application was tested on an LG OLED77G46LA, firmware 43.21.96, SDK 11.2.0.

| Check | Recorded result |
| --- | --- |
| Home, remote, pointer, settings and favorites | Passed on 2.2.0 |
| Standby/wake cycles | Six passed |
| Full reboot | G4 appeared automatically; settings and favorites retained |
| Preload policy after reboot | Matched the configured effective state |
| Exact 60-second sync timing on hardware | Not observed; covered by local simulation |
| Rollback to 2.1.1 and upgrade to 2.2.0 | Passed |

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
