# RouterGuard API

The Cloudflare Worker provides the account and privileged activation-key API used by the separate RouterGuard User and Admin Pages projects.

## Implemented

- Better Auth email/password authentication, verified-email requirement, secure sessions, TOTP MFA, backup codes and failed-challenge lockout.
- Signup flow with six-digit email OTP, followed by password creation after verification.
- Account profile name/photo updates, password changes, and authenticator enable/disable controls in the User Panel.
- Branded HTML email templates for verification, password reset and security alerts.
- Security alert emails for sign-in/MFA activity, password changes, authenticator changes, and profile name/photo changes. Where Cloudflare provides the data, alerts include approximate city/region/country, public IP and device/browser. This context is sent in the email and is not written to a separate security-history table.
- Admin access requires the server-controlled `admin` role and enrolled TOTP MFA.
- Admin activation-key create/list/revoke endpoints; key hashes, not raw keys, are stored in D1.
- Admin account enable/disable controls backed by a single current-state row per account in the existing D1 database. Disabling blocks sign-in and protected API access and revokes active sessions; administrator accounts cannot be disabled from this panel.
- Account entitlement lookup and activation-key redemption.

## Data storage approach

RouterGuard uses its existing Cloudflare D1 database because Better Auth needs persistent storage for account credentials, password hashes, verified-email state, sessions and MFA data. Activation-key hashes, activation counts and entitlement records are also stored because key redemption and plan checks depend on them.

This revision keeps only the minimal `account_access_controls` current-state table and the Admin enable/disable controls. It does not store login history, IP/device history, security events or admin-action history. A single row per account is updated in place when access changes; it is not an event log. Migration `0003_account_access_controls.sql` creates this table in the existing `routerguard-auth` D1 database. No new database or paid storage is required.

Security-alert context (IP, approximate location and device/browser) is included in notification emails only; it is not retained as a separate login/activity history by this Worker.

## Required Cloudflare configuration

- Worker URL: `https://routerguard.noreplylumichatai.workers.dev`
- D1 database binding: `routerguard-auth`
- Configured Pages project origins: `https://router-guard.pages.dev` and `https://router-guard-admin.pages.dev`; preview origins are listed in `worker/wrangler.toml`.
- Configure `BETTER_AUTH_URL` and a strong `BETTER_AUTH_SECRET` (at least 32 characters) as Worker environment/secrets.
- User Pages project: set `VITE_PORTAL=user`.
- Admin Pages project: set `VITE_PORTAL=admin`.
- Both Pages projects: `VITE_API_BASE_URL=https://routerguard.noreplylumichatai.workers.dev` is recommended. The frontend now has this same safe production fallback if the variable is omitted; an explicitly configured value still takes precedence.

## Branded Gmail delivery

Email delivery uses the Gmail API over HTTPS. Add these as encrypted Cloudflare Worker secrets:

- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_SECRET`
- `GOOGLE_REFRESH_TOKEN`
- Set the non-secret Worker variable `ROUTERGUARD_FROM_EMAIL` to the authorized sender address; the canonical value is maintained under `[vars]` in `worker/wrangler.toml`.

Keep `ROUTERGUARD_LOGO_URL` pointed to the deployed official logo. The OAuth client must be authorized for the narrow `https://www.googleapis.com/auth/gmail.send` scope. Never commit credentials or paste them into source control.

The code path and HTML templates are implemented. PR #57 sets `ALLOW_PUBLIC_SIGNUP=true` so ordinary users can register after that change is merged and the Worker is deployed. Public registration always receives the server-assigned `user` role; the role field is excluded from client input. Admin accounts are provisioned only through a trusted backend/operator process and must enroll authenticator MFA. Never expose admin provisioning through public signup. The signup and admin portals now fall back to the configured production Worker URL when `VITE_API_BASE_URL` is absent, and account forms display short API error messages instead of hiding every failure behind a generic message. Real inbox delivery is not verified until the owner configures OAuth secrets and completes end-to-end tests for OTP, resend, reset and security alerts.

## Final verification

1. Confirm the Worker is deployed from the intended commit and `GET /health` returns a healthy response.
2. Confirm the existing D1 binding and Better Auth schema are available.
3. Confirm the first owner account has the `admin` role through a controlled operator procedure.
4. Confirm exact Pages origins are present in `APP_ORIGINS`, and verify cross-origin session cookies on both deployed portals.
5. Test signup OTP, expiry/resend, password creation, login/logout, TOTP enrollment/challenge, backup-code single use, lockout, profile update, password change, key create/redeem/revoke and email delivery.
6. Confirm received security emails show correct public IP and approximate location, and that no secret or profile-photo contents are exposed.

## Current limitations

- Gmail delivery, Worker secrets, admin role assignment and real browser session behavior require owner-side Cloudflare/Gmail verification.
- Dashboard network/device rows remain demo data; the local agent is a foundation and does not yet perform router logins, packet capture, active scans or router configuration changes.
- Keep router credentials, packet captures, device history and traffic contents local; do not store them in D1.
