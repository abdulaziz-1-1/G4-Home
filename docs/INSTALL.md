# Installation and recovery

## Requirements

G4 Home requires an already-rooted TV with Homebrew Channel, root SSH access, Node.js 12+ and 100 MB of free developer storage. See [compatibility](COMPATIBILITY.md) for tested hardware.

Back up your settings and media, and confirm that SSH and stock LG Home are available before installing. Install while the TV is unused.

## Download and verify

Get `g4home-2.2.1.tar.gz` and `SHA256SUMS` from the same [release](https://github.com/abdulaziz-1-1/G4-Home/releases). Keep them in the same directory. The standalone IPK contains only the launcher.

The computer-side installer uses Python 3, SSH and SCP. It verifies the bundle against the manifest before transferring it.

## Compatibility check

Replace the example address and key path:

```sh
python tools/install_to_tv.py 192.0.2.10 /path/to/your-key dist/g4home-2.2.1.tar.gz --check
```

This extracts temporary files and runs the compatibility probe without installing or changing the Home selection. Exit status 2 indicates an unresolved compatibility warning.

## Install or update

```sh
python tools/install_to_tv.py 192.0.2.10 /path/to/your-key dist/g4home-2.2.1.tar.gz
```

Add `--set-home` to select G4 Home as the system Home app. Updates back up the existing installation and preserve `/media/developer/g4data`, including settings and the phone-pairing token.

Launch G4 Home and check Home/Back, remote navigation, apps, HDMI and audio. Pair a phone from Settings → Remote & Phone. Keep the pairing URL private.

## Recovery

Use the LG Home action to open stock Home, or Settings → Advanced → System to restore it as the default.

To restore a saved installation, run `restore-stable.sh` with the snapshot name reported by your installer. Historical development snapshots are not included in a fresh installation.

To uninstall:

```sh
sh /var/lib/webosbrew/g4dev/uninstall.sh
```

Uninstall keeps the data directory: settings, favorites, the pairing token, uploads and wallpapers. It clears the launcher's browser storage: recently played media, resume positions and cached thumbnails and artwork. A later installation starts with an empty recent-media list. The optional `--purge` flag also deletes settings, uploads and wallpapers. Removal re-enables Live Plus; review that preference afterwards.

Keep your previous bundle and SSH access available for recovery. See [TESTING.md](TESTING.md) for the installation and update checks.
