# Cloudflare backend setup (owner runbook)

This runbook keeps credentials in the owner's Cloudflare dashboard or local terminal. **Never paste secrets, OAuth tokens, router passwords, or recovery codes into GitHub issues, source files, or ChatGPT.**

## Current known configuration

- D1 database: `routerguard-auth`; ID is already configured in `worker/wrangler.toml`.
- Worker URL: `https://routerguard.noreplylumichatai.workers.dev`; this is already configured as `BETTER_AUTH_URL`.
- The current `APP_ORIGINS` values are `https://router-guard.pages.dev` and `https://router-guard-admin.pages.dev`. Treat these as expected values only; verify the actual Pages project domains and replace them if Cloudflare assigned different URLs.
- Better Auth schema bootstrap completed successfully on 2026-12-17. The temporary migration endpoint is being removed.
- Public signup is intentionally disabled by default with `ALLOW_PUBLIC_SIGNUP = "false"`. Keep it disabled until Gmail delivery, database migrations, Pages origins and end-to-end auth tests are complete.

## 1. Confirm the Worker deployment

In Cloudflare Dashboard, open **Workers & Pages → routerguard → Deployments** and confirm the latest `main` deployment succeeded. Open:

`https://routerguard.noreplylumichatai.workers.dev/health`

Expected JSON: `{"service":"routerguard","status":"ok"}`.

If the health check fails, inspect the private deployment/runtime logs before proceeding. Do not share secrets or private logs.

## 2. Apply RouterGuard-owned D1 tables

The repo includes the migration under `worker/migrations`. You can run it without installing Git or Wrangler on your PC by using the owner-triggered GitHub Actions workflow:

1. In Cloudflare Dashboard, create an API token with only the permissions needed for Workers deployment and D1 edit on this account. Do not use the Global API Key.
2. In GitHub, open **Settings → Secrets and variables → Actions** for `cypherxsamii/RouterGuard`.
3. Add repository secret `CLOUDFLARE_API_TOKEN` with the token value.
4. Add repository variable `CLOUDFLARE_ACCOUNT_ID` with your Cloudflare Account ID.
5. Open **Actions → Apply RouterGuard D1 migrations → Run workflow**. Type exactly `routerguard-auth` in the confirmation field and run it.
6. Open the workflow run and confirm Wrangler reports the migration applied to the intended remote database.

The workflow only runs on manual dispatch and requires the exact database confirmation. It applies RouterGuard's activation-key and audit tables; it does **not** create Better Auth's core or 2FA schema. Do not hand-write guessed Better Auth tables. Keep the API token in GitHub's encrypted secret store and revoke it if no longer needed.

## 3. Set secrets and deploy

Keep `BETTER_AUTH_SECRET` as an encrypted Cloudflare Worker secret (at least 32 characters). It is required permanently. Do not reuse an account password or send it in chat.

The one-time Better Auth schema bootstrap was reported as completed during setup; verify the live D1 schema before any new production rollout. There is no public migration endpoint. The repository retains a manually triggered GitHub Actions workflow (`.github/workflows/d1-migrations.yml`) for applying only the SQL migrations currently tracked in `worker/migrations`; it is not a substitute for Better Auth's version-specific schema. If a legacy `MIGRATION_SECRET` remains in Cloudflare or GitHub Actions, remove it only after confirming no currently deployed code or workflow references it.

Configure `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_REFRESH_TOKEN` as encrypted Worker secrets. The non-secret sender variable `ROUTERGUARD_FROM_EMAIL` is defined in `worker/wrangler.toml` under `[vars]` as `routerguard.official@gmail.com`; keep the Cloudflare Worker variable in sync with that value when managing settings in the dashboard. Keep `ROUTERGUARD_LOGO_URL` pointed at `https://router-guard.pages.dev/routerguard-logo.webp`. Never put OAuth credentials or `BETTER_AUTH_SECRET` in `wrangler.toml`.

## 6. Pages portals and Gmail

- Create separate Cloudflare Pages projects from this repo: user portal build variable `VITE_PORTAL=user`; admin portal `VITE_PORTAL=admin`.
- In both projects set `VITE_API_BASE_URL=https://routerguard.noreplylumichatai.workers.dev`.
- Use the actual Pages project URLs to set the Worker's exact `APP_ORIGINS`; no wildcard origins.
- Configure the Gmail OAuth secrets listed above only in Worker encrypted secrets. Never use a Gmail App Password.
- Test verification email, password reset, login/logout, session cookies, optional user TOTP, mandatory admin TOTP, backup-code single-use, lockout and cross-origin protections.
- Keep public signup disabled until all tests pass.
- Promote the first owner to `admin` only through a controlled operator procedure after MFA enrollment. Never add a public role-promotion endpoint.

## Safety boundaries

- `BETTER_AUTH_SECRET`, `MIGRATION_SECRET` and Gmail OAuth credentials are secrets. Never commit them or put them in `VITE_*` variables.
- Do not expose the Worker or local agent with broad CORS, `0.0.0.0`, port forwarding or public tunnels.
- D1 is for account/auth metadata, entitlements, key hashes and audit events only—not router passwords, packet captures, device history or traffic contents.
