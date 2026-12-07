# Privacy

## Local data

Settings, profiles, phone uploads, wallpapers and the pairing token are stored on the TV under `/media/developer/g4data`. Normal uninstall keeps this directory; `--purge` deletes it.

Diagnostics are stored locally. Remove personal data before attaching logs or screenshots to an issue.

## Phone companion

The companion uses HTTP on the local network. Its pairing URL contains a bearer token that grants access to companion controls. Keep the URL private, use a trusted LAN and leave the port closed to the internet.

## External services

Weather requests go to Open-Meteo using the configured city's coordinates. App catalogs and wallpaper downloads contact their respective providers. Downloaded files are cached on the TV.

Privacy controls affect selected LG services. Streaming applications and external providers retain their own network behavior and privacy settings.
