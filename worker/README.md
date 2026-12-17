# RouterGuard API foundation

This is a separate Cloudflare Worker API, not part of the static Pages build.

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
4. Generate Better Auth's core + 2FA schema using the installed version: `npx auth@1.6.0 generate`. Review the generated SQL and place/apply it as a D1 migration. Confirm it includes the configured `role` additional user field, `twoFactorEnabled`, and the `twoFactor` plugin table. Do not substitute a hand-written approximation of Better Auth's schema.
5. Apply the RouterGuard-owned migration with `npx wrangler d1 migrations apply routerguard-auth --remote`.
6. Set a high-entropy secret (at least 32 characters) using `npx wrangler secret put BETTER_AUTH_SECRET`. Never commit it or put it in Vite variables.
7. Deploy the Worker and test registration, login, logout, session cookies, TOTP enrollment + verification, backup-code single-use behavior, account lockout and cross-origin CSRF protection before connecting the dashboard.
8. Promote the first owner account to `admin` only through a controlled, authenticated operator procedure after that account has enrolled and verified TOTP. Never expose a public role-promotion endpoint.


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
