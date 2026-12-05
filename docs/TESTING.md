# Testing

## Original v2.0.0 evidence

The following is the recorded test evidence from the original OLED77G46LA development device (firmware 43.21.96). These results do not certify another model or the repackaged community edition.

| Test | Recorded result |
| --- | --- |
| Home from another app | Passed; approximately 0.8–0.9 seconds to visibility |
| Quick Settings and app exit | Passed after correction; direct return to launcher |
| Magic Remote and favorite reordering | Passed |
| Phone companion, text input, sending files and playback | Passed |
| Store install, open and removal | Passed with 2048 |
| LG Content Store with privacy controls | Loaded |
| Media playback | JPEG, H.264 1080p with SRT, HEVC 4K MKV and MOV tested |
| In-place installer update | 1.5 to 2.0.0 completed, pairing token retained |
| Physical USB drive | Pending |
| Scheduled power-off and night volume cap at their scheduled time | Pending |

Recorded comparison on the original device: background app memory 310 MB to 177 MB under a comparable foreground workload; launcher renderer approximately 68 MB to 49–51 MB after visual optimization. These are device-specific observations, not guaranteed savings.

## Community release checklist

- [ ] Source tree and package verification completed locally.
- [ ] Compatibility check passes on a listed test device.
- [ ] Full bundle installs and backend responds.
- [ ] Existing settings survive update.
- [ ] Stock Home, Home/Back and Magic Remote work.
- [ ] Phone pairing, typing, media and screenshots work with test data.
- [ ] Catalog install/removal and LG Store work.
- [ ] USB and scheduled features tested where equipment/time permits.
- [ ] Restore and uninstall verified without deleting unrelated data.

A new check is only marked passed after it is performed. For a bug report, record the exact build, model, firmware, steps and result. Share only redacted logs and nonpersonal screenshots.
