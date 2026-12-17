# Cloudflare backend setup (owner runbook)

This runbook keeps credentials in the owner's Cloudflare dashboard or local terminal. **Never paste secrets, OAuth tokens, router passwords, or recovery codes into GitHub issues, source files, or ChatGPT.**

## Current known configuration

- D1 database: `routerguard-auth`; ID is already configured in `worker/wrangler.toml`.
- Worker URL: `https://routerguard.noreplylumichatai.workers.dev`; this is already configured as `BETTER_AUTH_URL`.
- The current `APP_ORIGINS` values are `https://routerguard.pages.dev` and `https://routerguard-admin.pages.dev`. Treat these as expected values only; verify the actual Pages project domains and replace them if Cloudflare assigned different URLs.
- The Better Auth schema is not confirmed present in D1 until the owner completes the bootstrap below.
- Account signup must remain disabled until Gmail delivery, database migrations, Pages origins and end-to-end auth tests are complete.

## 1. Confirm the Worker deployment

In Cloudflare Dashboard, open **Workers & Pages → routerguard-api → Deployments** and confirm the latest `main` deployment succeeded. Open:

`https://routerguard.noreplylumichatai.workers.dev/health`

Expected JSON: `{"service":"routerguard-api","status":"ok"}`.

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

In **Workers & Pages → routerguard-api → Settings → Variables and Secrets**, add these as **encrypted secrets**, not plain-text variables:

- `BETTER_AUTH_SECRET` — unique random value, at least 32 characters; keep permanently.
- `MIGRATION_SECRET` — a different unique random value, at least 32 characters; temporary, only for the one-time schema bootstrap.

Do not reuse an account password. Do not send either value in chat. After saving, deploy the Worker if Cloudflare requests it.

The Gmail secrets are separate and can be configured later: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`, and `ROUTERGUARD_FROM_EMAIL`.

## 4. Run the one-time Better Auth schema bootstrap

You can run this without PowerShell using the manual GitHub Actions workflow:

1. In GitHub **Settings → Secrets and variables → Actions → Secrets**, add `MIGRATION_SECRET` with the same temporary value configured as an encrypted secret on the Cloudflare Worker. Never paste it into workflow inputs or chat.
2. Open **Actions → One-time Better Auth schema bootstrap → Run workflow**.
3. Type exactly `routerguard-api` in the confirmation field and run it.
4. Confirm the workflow reports `migrated` or `up-to-date`.

The workflow only sends the protected POST request to the fixed production Worker URL. It does not print the secret. If you prefer to run it locally, the PowerShell method below is an alternative; it prompts without echoing the secret:

```powershell
$workerUrl = "https://routerguard.noreplylumichatai.workers.dev"
$secure = Read-Host "Enter the temporary MIGRATION_SECRET" -AsSecureString
$ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
try {
  $migrationSecret = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)
  Invoke-RestMethod -Method Post -Uri "$workerUrl/internal/migrate" -Headers @{ Authorization = "Bearer $migrationSecret" }
}
finally {
  if ($ptr -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
  Remove-Variable migrationSecret -ErrorAction SilentlyContinue
  Remove-Variable secure -ErrorAction SilentlyContinue
}
```

A successful response reports `migrated` or `up-to-date`. If it fails, stop and inspect private Worker logs and the D1 binding; do not repeatedly retry blindly.

## 5. Immediately close the bootstrap route

After successful migration:

1. Delete the temporary secret from Cloudflare Worker secrets (or run `npx wrangler secret delete MIGRATION_SECRET`).
2. Remove the `/internal/migrate` route from `worker/src/index.ts` in a reviewed code change and deploy again.
3. Confirm `POST /internal/migrate` returns 404.

Do not leave the database migration endpoint enabled during normal service operation.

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
