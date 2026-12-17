# Cloudflare backend setup (owner runbook)

This runbook is for the repository owner. It deliberately keeps all credentials in the owner's terminal and Cloudflare dashboard. **Never paste secrets, OAuth tokens, router passwords, or account recovery codes into GitHub issues, source files, or ChatGPT.**

## What is ready and what is not

- The D1 database `routerguard-auth` has been created by the owner.
- The Worker code and D1 binding are in the repository, but `worker/wrangler.toml` still contains placeholder values.
- The Better Auth schema is not present in D1 until the owner completes the bootstrap below.
- The API is not production-ready until Gmail OAuth, Pages origins, database migration, and end-to-end auth tests are complete.
- This Worker stores account/auth metadata and app-owned activation-key/audit metadata only. It must not store router passwords, packet captures, or browsing/traffic history.

## 1. Prepare the Worker configuration

1. In Cloudflare Dashboard, open **Workers & Pages → D1 → routerguard-auth** and copy its Database ID.
2. In a local clone of this repository, edit `worker/wrangler.toml`:
   - Replace `REPLACE_WITH_CLOUDFLARE_D1_DATABASE_ID` with the D1 Database ID.
   - Replace the placeholder in `BETTER_AUTH_URL` with the actual Worker URL after choosing the Worker name/account subdomain.
   - Keep `APP_ORIGINS` limited to the exact Pages origins actually created for the user and admin portals. Do not add wildcard origins.
3. From PowerShell:
   ```powershell
   cd worker
   npm install
   npx wrangler whoami
   ```
   If Wrangler is not authenticated, run `npx wrangler login` and complete Cloudflare's browser authorization.

## 2. Apply RouterGuard-owned D1 tables

Run this from the `worker` directory:

```powershell
npx wrangler d1 migrations apply routerguard-auth --remote
```

Review the target database name in Wrangler's confirmation. This migration creates RouterGuard's activation-key and audit tables; it does **not** create Better Auth's core or 2FA schema.

## 3. Set secrets and deploy the Worker

Generate unique random values locally (at least 32 characters for the Better Auth and migration secrets). Do not reuse a Gmail or Cloudflare account password.

```powershell
npx wrangler secret put BETTER_AUTH_SECRET
npx wrangler secret put MIGRATION_SECRET
npx wrangler deploy
```

Wrangler prompts for each value. The migration route is disabled unless `MIGRATION_SECRET` is present and at least 32 characters long. The Worker URL printed after deployment must match `BETTER_AUTH_URL` in the configuration; update it and redeploy if needed.

## 4. Run the one-time Better Auth schema bootstrap

Use the actual deployed Worker URL. In PowerShell, this prompts for the temporary secret without echoing it:

```powershell
$workerUrl = Read-Host "Enter the deployed Worker URL (https://...)"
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

A successful response reports `migrated` or `up-to-date`. If it fails, do not repeatedly retry blindly; inspect private Worker logs and confirm the D1 binding and Better Auth schema compatibility first. Never publish the response if it contains operational details.

## 5. Immediately close the bootstrap route

After the schema is created:

1. Delete the temporary secret:
   ```powershell
   npx wrangler secret delete MIGRATION_SECRET
   ```
2. Remove the `/internal/migrate` route from `worker/src/index.ts` in a reviewed code change and deploy the Worker again.
3. Confirm `POST /internal/migrate` returns 404 after the redeployment.

Do not leave a database migration endpoint enabled during normal service operation, even though it requires a bearer secret.

## 6. Remaining production gates

- Create separate Cloudflare Pages projects for the user and admin portals, with build variables `VITE_PORTAL=user` and `VITE_PORTAL=admin`, and the exact deployed Worker URL in `VITE_API_BASE_URL`.
- Configure Worker `APP_ORIGINS` to the exact two Pages origins.
- Configure the dedicated Gmail OAuth sender using Cloudflare Worker secrets: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`, and `ROUTERGUARD_FROM_EMAIL`. Never use a Gmail App Password.
- Test email verification, password reset, login/logout, cookie behavior, optional user TOTP, mandatory admin TOTP, backup-code single-use, lockout, and cross-origin protections.
- Keep public signup disabled until email delivery and all auth tests pass.
- Promote the first owner to `admin` only through a controlled operator procedure after MFA enrollment. Never add a public role-promotion endpoint.

## Troubleshooting boundaries

- A D1 Database ID is an identifier, not a password, but keep it in the local Wrangler configuration unless it is needed for support.
- `BETTER_AUTH_SECRET`, `MIGRATION_SECRET`, and Gmail OAuth credentials are secrets. Never commit them or place them in `VITE_*` variables.
- Do not expose the Worker or local agent with broad CORS, `0.0.0.0`, port forwarding, or public tunnels.
- If the D1 schema migration fails, stop and inspect the Worker logs privately; do not hand-create guessed Better Auth tables.
