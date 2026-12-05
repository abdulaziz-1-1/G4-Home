# Installation, updates and recovery

## Before installing

This project does not root a television. It requires an already-rooted LG webOS television with Homebrew Channel, a working root SSH connection using your own key, Node.js 12 or newer and at least 100 MB free in the developer storage. The interface targets a WebAppMgr Chromium engine of at least 111; the tested device used Chromium 132.

Only OLED77G46LA with firmware 43.21.96 and SDK 11.2.0 has original hardware test evidence. See [compatibility](COMPATIBILITY.md). Do not install on another device simply because it runs webOS.

Make a separate backup of settings and any important media. Confirm you know how to access stock LG Home and SSH before changing the default Home application. Do not run the installer while someone is watching TV.

## Obtain and verify the bundle

Use the full g4home-2.1.1.tar.gz bundle and SHA256SUMS from the same trusted release, or build them as described in [BUILD.md](BUILD.md). Keep SHA256SUMS beside the archive. The IPK by itself contains the launcher only.

The computer-side installer requires Python 3 and the OpenSSH client (ssh and scp). Verify the identity of the TV's SSH server before accepting a new host key. Never share or upload your private key.

## Compatibility check

Replace the example TV address and private-key path below with your own.

```sh
python tools/install_to_tv.py 192.0.2.10 /path/to/your-key dist/g4home-2.1.1.tar.gz --check
```

The check transfers and extracts temporary installation files, then runs only the compatibility probe. It does not install the application or change the Home selection. A reported warning or exit status 2 means the hardware/firmware has not been verified. Hard failures also stop installation. Do not override warnings for ordinary use.

## Install or update

```sh
python tools/install_to_tv.py 192.0.2.10 /path/to/your-key dist/g4home-2.1.1.tar.gz
```

To explicitly select G4 Home as the system Home app, add the --set-home option. The installer backs up an existing G4 Home installation before updating it in place. It keeps the existing app data directory and per-device phone token.

After installation, launch G4 Home and confirm the app, service and remote navigation work before changing any additional settings. Then scan the pairing QR from Settings → Remote & Phone. Keep the code private.

## Updates

Build or download the next compatible full bundle, verify it, rerun the compatibility check and repeat installation. Keep a copy of your previous known-good bundle. A backup of the previous G4 Home installation is created before an in-place update, but this is not a complete television backup.

## Restore or remove

To visit the stock Home temporarily, use the LG Home option in G4 Home. To permanently restore the stock interface, use Settings → Advanced → System.

For a saved G4 Home snapshot, run the installed restore-stable.sh with the actual snapshot directory name shown by the installer. A fresh installation does not automatically contain the historical stable-v1.0 snapshot from the development television.

To remove G4 Home and its backend, run the installed uninstall.sh as root:

```sh
sh /var/lib/webosbrew/g4dev/uninstall.sh
```

The normal removal retains the G4 Home data directory. The optional --purge flag permanently removes its settings, uploads and wallpaper data; use it only after backing up anything you want to keep. Removal re-enables Live Plus; review your preference in LG settings afterwards. It does not remove Homebrew Channel or undo the television's root setup.

A rollback can fail on unsupported firmware. If the interface does not load, use your existing SSH access and the removal/restore scripts. Do not factory-reset or change firmware just to recover G4 Home.

## First-use checks

Test Home and Back, opening an ordinary app, stock Home return, the LG Content Store, the phone companion, audio and HDMI. Enable privacy and automation settings individually after these checks. See [TESTING.md](TESTING.md).
