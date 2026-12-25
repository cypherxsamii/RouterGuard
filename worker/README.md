# RouterGuard account service

The Cloudflare Worker provides the secure account API used by the RouterGuard website.

## Account features

- Email-verified registration using a six-digit one-time code, followed by first-time password setup.
- Secure email/password sign-in, session management, authenticator-based two-step verification, one-time recovery codes and failed-challenge lockout.
- Profile display-name and picture updates, password changes, and security settings.
- Branded HTML email templates for verification, password recovery and account-security notifications.
- Security notifications for sign-in, password, authenticator and profile changes. Where Cloudflare provides the data, messages can include public IP, approximate network location and device/browser context. This context is sent by email and is not retained as a separate activity history.
- Account entitlement lookup and activation-key redemption.

## Data storage

RouterGuard uses its existing Cloudflare D1 database for account credentials, password hashes, verified-email state, sessions, MFA data, activation-key hashes and entitlement records. It does not store router login credentials, packet captures, DNS history or traffic payloads.

The account access controls table holds only the current account access state. It is not a login or activity event log. Migrations 0001–0004 create the application tables, Better Auth core + two-factor schema, account access controls and activation-key router limits in the existing database; no new database or paid storage is required.

The Better Auth D1 schema is checked into `worker/migrations/0002_better_auth_schema.sql`. Run `npm run test:migrations` from `worker/` to apply every migration to an isolated local D1 database and assert the required auth, MFA and account tables/columns. CI runs this check automatically. It does not touch the remote database.

## Required service configuration

- Worker URL: https://routerguard.noreplylumichatai.workers.dev
- D1 binding: routerguard-auth
- `GET /health` is a liveness check. `GET /ready` checks the required D1 auth tables, Better Auth configuration, and Gmail delivery configuration without returning secret values. It returns HTTP 503 while required dependencies are not ready. When public signup is enabled, Gmail delivery must also be configured for readiness.
- Configure BETTER_AUTH_URL and a strong BETTER_AUTH_SECRET (at least 32 characters) as Worker secrets.
- Configure the website's VITE_API_BASE_URL to the intended account API for non-production builds. Preview hosts must use a dedicated non-production API; never point a preview at production data.
- Keep the Worker origin allowlist restricted to the exact website origins that should be able to use the service.

## Branded Gmail delivery

The current Worker implementation sends branded verification, OTP, password-reset and security emails through Gmail SMTP over TLS (`smtp.gmail.com:465`). It authenticates with the sender mailbox and a Google App Password. It does **not** currently use the Gmail API or OAuth refresh tokens.

Configure these values only in the intended Cloudflare Worker environment:

- `GOOGLE_APP_PASSWORD` as an encrypted Worker secret (the Google App Password for the sender mailbox; never the normal Google account password).
- `ROUTERGUARD_FROM_EMAIL` as the sender mailbox variable, matching the mailbox that issued the App Password.
- `ROUTERGUARD_LOGO_URL` as the official HTTPS logo URL. The mailer also has a self-contained fallback mark.

Never commit the App Password or place it in Vite variables, D1, browser storage, source control or chat. `/ready` checks only whether the required configuration values are present; it does not authenticate to Gmail or prove inbox delivery. Actual delivery must be tested by sending messages to a controlled test inbox. SMTP failures must not be reported as successful delivery.

## Administrator Gmail delivery test

After the Worker has been configured in the intended environment, sign in to the admin portal with an administrator account that has authenticator-based MFA enabled. Send an authenticated `POST` request to `/api/admin/email/test` using the browser's existing authenticated session. The Worker sends a test security email only to that verified administrator's own account address. A successful response means Gmail accepted the message; it does not guarantee inbox placement. If the request fails, inspect Cloudflare Worker logs for the safe SMTP diagnostic. Never share or paste the App Password or raw authorization headers.

## Verification checklist

1. Confirm the Worker is deployed from the intended release and `GET /health` returns a healthy response.
2. Confirm `GET /ready` returns HTTP 200 and the database schema and authentication configuration checks are true before account testing. When public signup is enabled, `emailDeliveryConfigured` must also be true. The endpoint checks required D1 tables and presence of configuration only; it does not prove that Google credentials are valid or that an email reaches an inbox. It never returns secret values.
3. Confirm the existing D1 binding and Better Auth schema are available. The checked-in migration sequence includes Better Auth core and two-factor tables; apply pending migrations to the intended database only after reviewing the target and backup status.
4. Confirm exact website origins are present in the Worker origin allowlist and test cross-origin session cookies.
5. Test registration OTP, expiry, resend, password creation, login/logout, authenticator enrollment/challenge, recovery-code single use, lockout, profile update and password change.
6. Test activation-key redemption and account entitlement responses.
7. Confirm received security emails show the correct public IP and clearly approximate location, and never expose passwords, authenticator codes, recovery codes or profile-photo contents.

## Current limitations

- Gmail delivery, Worker secrets and real browser session behavior require owner-side Cloudflare/Gmail verification.
- Router profiles remain browser-local metadata. A customer-managed TR-069/CWMP enrollment foundation supports authenticated, read-only Inform identity checks and a bounded identity/uptime query. It tries the legacy InternetGatewayDevice data model first, then retries the standard TR-181 Device data model when the legacy query faults or returns no allowlisted fields. This improves protocol coverage but does not prove any specific router model/firmware works, and it does not provide router configuration commands, traffic monitoring, packet capture or inline filtering. Exact HG8546M firmware and ACS editability remain unverified.
- The account Worker does not accept router credentials, router cookies, packet captures, DNS history or traffic payloads.
- Keep router credentials, packet captures, device history and traffic contents local; do not store them in D1.


## Practical release status (December 2026)

The repository contains the public ordinary-user signup flow, email OTP, first-password setup, email/password sign-in, user MFA, separate admin sign-in with server-side role + MFA checks, and branded Gmail templates. Public signup is enabled in the checked-in Worker configuration; public admin registration is not supported. These are implementation facts, not evidence of a successful live deployment or inbox delivery.

Before real users are invited, complete the account/email live-verification checklist in `docs/RELEASE_AND_PRE_RELEASE_TESTING.md` against a dedicated non-production Worker and D1 database. `/ready` verifies required configuration values are present; it does not authenticate with Google or prove that messages arrive. Do not share or commit OAuth secrets.

## Current CWMP implementation status (December 2026)

The customer-managed CWMP/ACS flow now includes bounded, read-only collection foundations in addition to router identity enrollment:

- Connected-host inventory via TR-181 Device.Hosts and legacy TR-098 InternetGatewayDevice LANDevice Hosts. The legacy path checks up to four LAN interfaces and caps the combined inventory.
- TR-181 Ethernet interface byte/packet counters, with 64-bit-safe parsing and conservative per-second byte rates derived from successive authenticated snapshots.
- TR-181 Wi-Fi object counts with a TR-098 WLAN-configuration-count fallback. This exposes inventory counts only; it does not configure Wi-Fi or reveal wireless credentials.
- Authenticated Inform identity checks and model/firmware DeviceInfo remain prerequisites for interpreting router-reported data.

These are protocol foundations, not universal compatibility guarantees. Support depends on the exact hardware, firmware, CWMP configuration, exposed parameters and owner authorization. Traffic counters are interface totals, not per-device attribution or packet-level visibility.

**Still not implemented or verified on real routers:** automatic Wi-Fi connection/configuration, per-device blocking, DNS changes, QoS/traffic shaping, firewall changes, reboot, configuration restore, packet capture, payload inspection and inline filtering. The command-policy endpoint is only a fail-closed authorization gate. A policy decision that passes backend checks is not evidence that a router command was sent or executed. Router identity alone does not prove ownership or router-side authorization. Do not present write operations as active controls until an exact model/firmware execution path, router-side authorization, owner confirmation, recovery procedure and real-device tests are complete.

The Worker cannot directly reach a customer's private LAN. The intended no-PC-agent architecture depends on the router initiating an outbound CWMP management connection to the ACS. No local PC relay or localhost agent is required.

For focused regression checks, run the router CWMP and command-policy Node tests from the worker directory with: node --test src/router-cwmp-*.test.mjs src/router-command-policy.test.mjs
