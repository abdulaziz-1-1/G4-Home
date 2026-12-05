# Privacy and network use

G4 Home stores its configuration, family profiles, phone uploads, wallpaper cache and pairing token on the television. It does not require signing in to a developer-operated account. Removing the application normally keeps the G4 Home data directory; purging it is a separate destructive action.

## Network services

The phone companion is an HTTP service for the local home network. Its URL and QR code contain a bearer token. A person who has that token can use authorized companion controls. Do not share the token, forward its port through a router, expose it to the public internet, or use the companion on an untrusted network. HTTP does not provide transport encryption. Treat the television's existing root access as privileged.

## External providers

The weather feature queries Open-Meteo using the configured city's coordinates. The app catalog contacts its listed catalog providers. Wallpaper collections and daily nature images contact their respective providers; files are cached locally. These services may receive network information as part of normal requests, and their own terms apply.

The privacy controls can reduce selected LG advertising, recognition or telemetry activity. They are not a guarantee that all network activity or third-party tracking is disabled. Check the LG system settings and application privacy preferences independently.

## Sharing diagnostics

Do not share pairing URLs, SSH keys, account details, network identifiers, family names, media, or full unredacted logs. Use a test file and generic screenshots for reproducible bug reports.
