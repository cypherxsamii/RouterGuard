# RouterGuard API foundation

This is a separate Cloudflare Worker API, not part of the static Pages build. Better Auth schema was initialized against the bound D1 database using Better Auth’s native migration API. The one-time migration endpoint and temporary secret have been removed.

## Security model

- Better Auth owns password authentication, sessions, verification data and TOTP.
- TOTP enrollment must be verified before 2FA is enabled; failed challenges are locked for 15 minutes after five attempts.
- User role is a server-controlled additional field. Public sign-up cannot submit or change it.
- The admin status endpoint requires an authenticated account, the server-side `admin` role and enrolled 2FA.
- Activation-key tables store key hashes only. Actual key issue/redeem/revoke endpoints are intentionally not exposed in this foundation.
- The Worker accepts browser requests only from the configured Pages origin. Cookies are HttpOnly, Secure and SameSite=None for the separate API origin. Better Auth's trusted-origin/CSRF protections remain enabled.

## Current Cloudflare configuration

- Worker URL: `https://routerguard.noreplylumichatai.workers.dev`
- D1 database: `routerguard-auth`
- D1 ID is configured in `wrangler.toml`.
- `APP_ORIGINS` currently lists `https://routerguard.pages.dev` and `https://routerguard-admin.pages.dev`. These are expected origins, not proof that both Pages projects exist. Replace them with the exact origins Cloudflare assigns to the actual user/admin Pages projects before connecting the portals.

## Before enabling account features

1. Confirm the Worker is deployed from the latest `main` branch and `GET /health` returns `{"service":"routerguard-api","status":"ok"}`.
2. Confirm the D1 database binding points to `routerguard-auth`.
3. Apply the RouterGuard-owned migration with `npx wrangler d1 migrations apply routerguard-auth --remote`. This creates only RouterGuard's activation-key and audit tables; it does not create Better Auth tables.
4. Set `BETTER_AUTH_SECRET` as a Cloudflare Worker secret (at least 32 characters). Never commit it or put it in Vite variables.
5. The Better Auth core + 2FA schema bootstrap has completed. The temporary `/internal/migrate` endpoint and `MIGRATION_SECRET` are being retired; do not recreate or expose a public schema-migration endpoint.
6. Create separate user/admin Pages projects. Set `VITE_PORTAL=user` and `VITE_PORTAL=admin` respectively, and set `VITE_API_BASE_URL=https://routerguard.noreplylumichatai.workers.dev` in both. Update Worker `APP_ORIGINS` to the exact origins actually assigned to those projects.
8. Test registration, login, logout, session cookies, TOTP enrollment + verification, backup-code single-use behavior, account lockout and cross-origin CSRF protection before connecting/advertising account features.
9. Promote the first owner account to `admin` only through a controlled, authenticated operator procedure after that account has enrolled and verified TOTP. Never expose a public role-promotion endpoint.

## Branded Gmail delivery (OAuth API)

Email verification uses a branded six-digit OTP email. Codes expire after five minutes, allow three verification attempts, are stored as hashes, and are rate-limited to three send/check requests per minute by Better Auth. Resend rotates the code. The HTML email clearly instructs recipients to check their inbox and, if missing, their Junk or Spam folder. The current signup screen collects the password before sending the verification code; moving password creation to a post-verification step remains a separate workflow change.

RouterGuard sends verification and password-reset messages through the Gmail API over HTTPS. It does **not** use Gmail SMTP or a Gmail App Password. Google OAuth refresh credentials belong only in encrypted Cloudflare Worker secrets. The app requests the narrow `https://www.googleapis.com/auth/gmail.send` scope.

Before enabling public signup:
1. Create/use the dedicated RouterGuard Gmail mailbox and enable Google 2-Step Verification.
2. In Google Cloud Console, configure the OAuth consent screen and confidential OAuth client.
3. Authorize the mailbox for Gmail API `gmail.send` and obtain a refresh token through a secure OAuth flow. Do not paste credentials into source code, GitHub, or ChatGPT.
4. Add Worker secrets: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`, and `ROUTERGUARD_FROM_EMAIL`.
5. Keep `ROUTERGUARD_LOGO_URL` pointed to the official logo hosted on the deployed user Pages site.
6. Test verification, expired/used links, resend, password reset, Gmail delivery failures and rate limits.

## Current limitations

- This is a backend foundation, not a finished account system. The dashboard is not yet connected to it.
- Gmail OAuth delivery is implemented but is not live until owner-created OAuth credentials are configured as Worker secrets and end-to-end tests pass.
- No admin key-generation endpoints or plan entitlement enforcement are implemented yet.
- A custom Worker route or same-origin Pages proxy may be preferable for production cookie deployment; verify browser cookie behavior on the real Pages domains.
- Keep D1 limited to account/auth metadata, entitlements, key hashes and audit events. Never store router passwords, packet captures, device history or traffic contents.
