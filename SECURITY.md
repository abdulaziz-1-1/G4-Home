# Security

The backend runs with root privileges. The phone companion uses HTTP and a per-device bearer token; keep it on a trusted LAN and keep its pairing URL private.

On the TV, the loopback service refuses requests from websites, and actions and sensitive reads require the token. Another app installed on the TV can still obtain that token from the loopback service, so install only apps you trust.

Report vulnerabilities through the repository's Security tab. If private reporting is unavailable, open an issue asking for a private contact method without including exploit details, credentials or device data.

Include the affected version, impact and a minimal reproduction.
