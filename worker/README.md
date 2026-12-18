# RouterGuard API

The Cloudflare Worker provides the account and privileged activation-key API used by the separate RouterGuard User and Admin Pages projects.

## Implemented in the current source

- Better Auth email/password authentication, verified-email requirement, secure sessions, TOTP MFA, backup codes and failed-challenge lockout.
- Signup flow: name and email, six-digit email OTP, then password creation after verification.
- Account profile name/photo updates, password changes, and authenticator enable/disable controls in the User Panel.
- Branded HTML email templates for verification, password reset and security alerts.
- Security alerts for successful sign-in/MFA activity, password changes, authenticator changes, and profile name/photo changes. Where Cloudflare provides the data, alerts include approximate city/region/country, public IP and device/browser. IP-based location can be inaccurate, particularly with VPNs and mobile networks.
- Admin access requires the server-controlled `admin` role and enrolled TOTP MFA.
- Admin activation-key create/list/revoke endpoints; key hashes, not raw keys, are stored in D1. Creation, redemption and revocation are written to the admin audit table.
- Admin user listing and disable/re-enable controls for non-administrator accounts. Disabled accounts are blocked from sign-in and account API use; administrator accounts cannot be changed from this screen.
- Searchable recent security events for sign-in, MFA, profile, password and account-access changes, including IP and approximate location where available.
- Account entitlement lookup and activation-key redemption.

## Required Cloudflare configuration

- Worker URL: `https://routerguard.noreplylumichatai.workers.dev`
- D1 database binding: `routerguard-auth`
- The configured Pages project origins are `https://router-guard.pages.dev` and `https://router-guard-admin.pages.dev`; the current PR preview origins are listed in `worker/wrangler.toml`. Replace these with any custom domains actually attached to the Pages projects before production use. The Worker must be redeployed after changing these variables.
- Configure `BETTER_AUTH_URL` and a strong `BETTER_AUTH_SECRET` (at least 32 characters) as Worker environment/secrets.
- User Pages project: set `VITE_PORTAL=user`.
- Admin Pages project: set `VITE_PORTAL=admin`.
- Both Pages projects: set `VITE_API_BASE_URL=https://routerguard.noreplylumichatai.workers.dev`.

Apply the RouterGuard-owned D1 migration with:

```sh
cd worker
npx wrangler d1 migrations apply routerguard-auth --remote
```

The Better Auth core and two-factor schema is managed separately by Better Auth's native migration API. Do not recreate a public migration endpoint or commit migration secrets.

## Branded Gmail delivery

Email delivery uses the Gmail API over HTTPS, not SMTP or an App Password. Add these as encrypted Cloudflare Worker secrets:

- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_SECRET`
- `GOOGLE_REFRESH_TOKEN`
- `ROUTERGUARD_FROM_EMAIL`

Keep `ROUTERGUARD_LOGO_URL` pointed to the deployed official logo at `https://router-guard.pages.dev/routerguard-logo.webp` (or the confirmed production user-domain equivalent). The OAuth client must be authorized for the narrow `https://www.googleapis.com/auth/gmail.send` scope. Never commit credentials or paste them into source control.

The code path and HTML templates are implemented, but real inbox delivery is not verified until the owner configures the OAuth secrets and completes end-to-end tests for OTP, resend, reset and security alerts.

## Owner-side final verification still required

1. Confirm the Worker is deployed from the intended commit and `GET /health` returns a healthy response.
2. Confirm D1 binding and apply the RouterGuard-owned migration.
3. Confirm Better Auth tables exist and that the first owner account has been promoted to `admin` only through a controlled operator procedure.
4. Confirm exact Pages origins are present in `APP_ORIGINS`, and verify cross-origin session cookies on both deployed portals.
5. Test signup OTP, expiry/resend, password creation, login/logout, TOTP enrollment/challenge, backup-code single use, lockout, profile update, password change, key create/redeem/revoke and email delivery.
6. Confirm the received security emails show the correct public IP and approximate location, and that no secret or profile-photo data is exposed.

## Current limitations

- The new account-control and security-event features require migration `0002_account_controls_security_events.sql` to be applied before they are available in the Admin Panel.
- The audit table records administrator actions; the separate security-events table records account security activity. Keep retention and access restricted to verified administrators.
- Dashboard network/device rows remain demo data; the local agent is a foundation and does not yet perform router logins, packet capture, active scans or router configuration changes.
- Gmail delivery, D1 migration state, Worker secrets, admin role assignment and real browser session behavior require owner-side Cloudflare/Gmail verification.
- Keep router credentials, packet captures, device history and traffic contents local; do not store them in D1.
