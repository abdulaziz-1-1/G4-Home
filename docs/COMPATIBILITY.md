# Compatibility

## Hardware evidence

| Model | Firmware | SDK | Original release | Community package |
| --- | --- | --- | --- | --- |
| LG OLED77G46LA (G4, 77-inch) | 43.21.96 | 11.2.0 | Original v2.1.1 installed and tested | Packaging and compatibility changes not yet tested on hardware |
| Other regional G4 variants | Any | Any | Not verified | Not verified |
| Other LG OLED, QNED, NanoCell or UHD models | Any | Any | Not verified | Not verified |

The fact that a television runs webOS does not establish compatibility. Regional variants, firmware changes, system services, permissions and available resources can differ.

## Requirements

- Existing Homebrew Channel, root SSH access and writable developer storage.
- Node.js 12+ and a sufficiently recent WebAppMgr engine; Chromium 111+ is the visual target.
- At least 100 MB free for the software. Personal media and downloaded backgrounds require additional storage.

The installer reports the model, SDK, firmware and runtime requirements. Unknown or mismatched versions generate warnings. The normal installation path must not be used when warnings remain unresolved.

## Feature limits

- USB detection, browsing and playback on a real USB drive were not part of the completed acceptance run.
- Daily scheduled power-off and the night-time volume limit need real-time confirmation.
- The interface is rendered at 1920×1080 on the tested television; compatible video can use the TV's hardware decoder at higher resolution.
- Media format support depends on the TV decoder and file encoding.
- The phone companion uses HTTP on a trusted LAN, not an internet-accessible remote service.
- Third-party applications, catalog entries and downloaded artwork may change independently.
- The project does not replace the LG picture/audio pipeline, provide VPN software, root a device or claim certification by LG.

## Report a tested device

Use the compatibility issue form and include model, firmware, SDK, Node version, the check output (redacted) and results for Home, remote, store, media and recovery. Do not attach tokens, SSH keys, screenshots of family data or full unredacted system logs.
