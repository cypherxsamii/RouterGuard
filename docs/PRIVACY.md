# Privacy and data handling

RouterGuard separates account/entitlement data from router-local information. The hosted dashboard and Worker do not join the user's LAN and do not act as a router traffic relay.

## Router information

- Router credentials, router-origin cookies and management-session tokens must remain within the router's own browser origin/session. They must not be sent to RouterGuard cloud services, D1 or application local storage.
- Automated router requests, where supported, originate directly from the user's browser on the same local network. Browser security controls must not be bypassed.
- Device inventory, DNS history, traffic history and packet captures must not be uploaded to D1 or routed through a cloud relay.
- RouterGuard must not claim to decrypt HTTPS, VPN or encrypted-DNS content.
- Unsupported integrations must not display illustrative/sample rows as live router observations.

## Local user data

Users must be able to stop supported monitoring, delete locally retained RouterGuard data, configure retention where implemented and export selected local files. Local data handling must be clearly labelled; browser storage is not a substitute for a secure router credential vault.

Packet capture and persistent traffic-history features are not considered available until an exact supported router/firmware integration, explicit consent flow, visible session controls, storage limits and deletion behavior have been implemented and tested.

## Retired architecture

No Windows/Linux companion agent, localhost daemon, LAN bridge, pairing code, mobile-to-PC relay or cloud router proxy is part of the product. Do not reintroduce those paths without explicit product approval and a separately reviewed privacy/security design.
