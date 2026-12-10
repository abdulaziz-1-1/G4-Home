# Architecture

```mermaid
flowchart LR
  R[Remote / Magic Remote] --> UI[G4 Home web launcher]
  UI --> API[Local Node service]
  P[Phone browser on trusted LAN] --> API
  API --> OS[webOS Luna services]
  API --> DATA[Local settings and media]
  API --> CATALOG[External catalog / weather / artwork]
  H[Homebrew boot hooks] --> API
```

## Components

| Directory | Responsibility |
| --- | --- |
| g4dev/launcher/src | Web application, styling, navigation, localization and UI pages |
| g4dev/service | Node backend, Luna integration, phone companion and feature modules |
| g4dev/register | Service registration metadata |
| g4dev/scripts/init.d | Non-blocking startup hooks |
| g4dev/install | Installation and removal |
| tools | Computer-side build, verification and installation |

The launcher runs in WebAppMgr. The backend runs as root and uses webOS Luna services for application management, input and device controls.

## Interfaces and state

The UI uses a loopback HTTP service on port 8765. It refuses requests that carry a website's origin or another host name; actions and sensitive reads (screen capture, local files, on-demand fetches, forced refreshes) require the token, and the UI adds it to local media URLs. The phone companion uses port 8766 on the LAN and a per-device bearer token. HTTP is not encrypted. The browser companion is intended for a trusted local network, not exposure to the public internet.

Settings, profiles, the pairing token, uploads and downloaded wallpapers are stored under /media/developer/g4data. The installer preserves this directory on updates.

Catalog, weather and wallpaper features contact their external providers when used.

## Boot and recovery

The project is integrated through Homebrew Channel's startup mechanism. Startup hooks return promptly and work is handled by the backend. Selecting G4 Home as the default Home app is separate from installing the application. The existing stock LG interface is not replaced on disk.

Use the installer-created backups and uninstall/restore scripts for rollback. Behavior on firmware other than the tested configuration must be verified before use.
