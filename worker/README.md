# RouterGuard API foundation

This is a separate Cloudflare Worker API, not part of the static Pages build. Better Auth's schema is created against the bound D1 database through a temporary, owner-secret-gated migration endpoint; no guessed Better Auth SQL is committed.

## Security model

- Better Auth owns password authentication, sessions, verification data and TOTP.
- TOTP enrollment must be verified before 2FA is enabled; failed challenges are locked for 15 minutes after five attempts.
- User role is a server-controlled additional field. Public sign-up cannot submit or change it.
- The admin status endpoint requires an authenticated account, the server-side `admin` role and enrolled 2FA.
- Activation-key tables store key hashes only. Actual key issue/redeem/revoke endpoints are intentionally not exposed in this foundation.
- The Worker accepts browser requests only from the configured Pages origin. Cookies are HttpOnly, Secure and SameSite=None for the separate API origin. Better Auth's trusted-origin/CSRF protections remain enabled.

## Before deployment

1. Create a Cloudflare D1 database named `routerguard-auth`.
2. Put its ID in `wrangler.toml`; set the real Pages origin and Worker URL.
3. Install dependencies with `npm install` inside this directory.
4. Apply the RouterGuard-owned migration with `npx wrangler d1 migrations apply routerguard-auth --remote`. This creates only RouterGuard's activation-key and audit tables; it does not create Better Auth tables.
5. Set a high-entropy secret (at least 32 characters) using `npx wrangler secret put BETTER_AUTH_SECRET`. Never commit it or put it in Vite variables.
6. Set a separate, temporary high-entropy migration secret using `npx wrangler secret put MIGRATION_SECRET`. Deploy the Worker, then make one authenticated **POST** request to `/internal/migrate` with header `Authorization: Bearer <MIGRATION_SECRET>`. The Worker uses Better Auth v1.6's `getMigrations(auth.options)` against the bound D1 database to create its exact core + 2FA schema, including the configured `role` field and `twoFactorEnabled`. This is an owner-only bootstrap endpoint, not a public feature. Do not put the secret in browser code, Git, or chat.
7. Confirm the migration response is `migrated` or `up-to-date`, then immediately remove the temporary secret with `npx wrangler secret delete MIGRATION_SECRET` and remove the `/internal/migrate` route in a follow-up code change/deployment. Never leave a schema-migration endpoint enabled for normal operation.
8. Test registration, login, logout, session cookies, TOTP enrollment + verification, backup-code single-use behavior, account lockout and cross-origin CSRF protection before connecting the dashboard.
9. Promote the first owner account to `admin` only through a controlled, authenticated operator procedure after that account has enrolled and verified TOTP. Never expose a public role-promotion endpoint.


## Branded Gmail delivery (OAuth API)

RouterGuard sends verification and password-reset messages through the Gmail API over HTTPS. It does **not** use Gmail SMTP or a Gmail App Password. This is the supported Worker-friendly approach: Google OAuth refresh credentials are stored only as encrypted Cloudflare Worker secrets, and the app requests the narrow `https://www.googleapis.com/auth/gmail.send` scope. Never put OAuth secrets or tokens in Git, Vite variables, D1, browser storage, or chat.

Before enabling public signup:
1. Create a dedicated Gmail mailbox for RouterGuard and enable Google 2-Step Verification.
2. In Google Cloud Console, create an OAuth client for a confidential web/server application and configure its consent screen.
3. Authorize the mailbox for the Gmail API `gmail.send` scope and obtain a refresh token through a secure OAuth authorization-code flow. Do not paste credentials into source code.
4. Add Worker secrets with `npx wrangler secret put GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`, and `ROUTERGUARD_FROM_EMAIL`.
5. Set `ROUTERGUARD_LOGO_URL` to the official logo URL served by the deployed user Pages site. The mailer attaches it inline using Content-ID `routerguard-logo`.
6. Deploy, then test signup verification, expired/used links, resend, password reset, Gmail delivery failures and rate limits before advertising account signup.

The Gmail API sender is implemented, but it is not live until the owner configures these secrets and the real logo URL. No Gmail password or App Password is needed or accepted by this integration.
\n## Current limitations

- This is a backend foundation, not a finished account system. The dashboard is not yet connected to it.
- Gmail API OAuth delivery is implemented but awaits owner-created Google OAuth credentials and Cloudflare Worker secrets. Do not advertise production-ready signup until Gmail delivery is configured and end-to-end tested.
- No admin key-generation endpoints or plan entitlement enforcement are implemented yet.
- Replace the placeholder Worker URL and Pages origin before deployment. A custom Worker route or same-origin Pages proxy may be preferable for production cookie deployment.
- Keep D1 limited to account/auth metadata, entitlements, key hashes and audit events. Never store router passwords, packet captures, device history or traffic contents here.
