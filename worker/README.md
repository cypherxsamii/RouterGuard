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
4. Generate Better Auth's core + 2FA schema using the installed version: `npx auth@latest generate`. Review the generated SQL and place/apply it as a D1 migration. Do not substitute a hand-written approximation of Better Auth's schema.
5. Apply the RouterGuard-owned migration with `npx wrangler d1 migrations apply routerguard-auth --remote`.
6. Set a high-entropy secret (at least 32 characters) using `npx wrangler secret put BETTER_AUTH_SECRET`. Never commit it or put it in Vite variables.
7. Deploy the Worker and test registration, login, logout, session cookies, TOTP enrollment + verification, backup-code single-use behavior, account lockout and cross-origin CSRF protection before connecting the dashboard.
8. Promote the first owner account to `admin` only through a controlled, authenticated operator procedure after that account has enrolled and verified TOTP. Never expose a public role-promotion endpoint.

## Current limitations

- This is a backend foundation, not a finished account system. The dashboard is not yet connected to it.
- Email verification and password-reset delivery are not configured because no email provider or paid service is assumed. Do not advertise production-ready signup until a secure verification/recovery delivery path is chosen.
- No admin key-generation endpoints or plan entitlement enforcement are implemented yet.
- Replace the placeholder Worker URL and Pages origin before deployment. A custom Worker route or same-origin Pages proxy may be preferable for production cookie deployment.
- Keep D1 limited to account/auth metadata, entitlements, key hashes and audit events. Never store router passwords, packet captures, device history or traffic contents here.
