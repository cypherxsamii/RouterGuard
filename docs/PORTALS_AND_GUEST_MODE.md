# Separate portals and Guest Mode

## Deployment model

Build the same Vite project twice from the same repository:

| Cloudflare Pages project | Build environment | Intended URL |
| --- | --- | --- |
| `routerguard` | `VITE_PORTAL=user` | `routerguard.pages.dev` |
| `routerguard-admin` | `VITE_PORTAL=admin` | `routerguard-admin.pages.dev` |

Cloudflare assigns a `pages.dev` hostname only if the project name is available. These are proposed names, not reserved URLs. Both projects use root directory `/`, build command `npm run build`, output directory `dist`. Set `VITE_API_BASE_URL` to the deployed Worker URL on both projects when the API is configured.

## User portal and guest mode

- The user build opens the branded welcome screen.
- Continue as guest opens the existing local workspace without creating an account or sending information to the account API.
- The current workspace still contains clearly labelled illustrative/demo rows and does not imply a live router connection.
- Account sign-in/signup is intentionally not enabled until verified-email delivery, password reset, and end-to-end account tests are implemented.
- Do not store router credentials, packet captures, DNS history or traffic history in D1.

## User authenticator security (optional)

- Google Authenticator or another standard TOTP authenticator is an opt-in security setting for normal user accounts.
- User signup and login must work with email/password without authenticator enrollment. Users may enable TOTP later from Account Security; enabling it requires password confirmation and successful verification of the first authenticator code.
- Once a user enables TOTP, subsequent password sign-ins require the authenticator code. Users can turn it off only after re-authenticating with their password; recovery codes must be provided and safely stored by the user.
- The Better Auth two-factor plugin supports enrollment, verification, disabling and backup codes. The current portal milestone does not yet include the user's Account Security settings screen, so optional TOTP is supported by the auth backend but is not yet exposed as a finished user-facing control.
- Administrator accounts are different: TOTP enrollment is mandatory, and the server refuses admin access unless the authenticated account has the server-side admin role and verified TOTP enabled.

## Admin portal

- The admin build uses a separate entry screen and does not expose the admin navigation item in the user workspace.
- It checks `GET /api/admin/status` with cookies before showing the admin console.
- Sign-in uses Better Auth email/password and requests a TOTP challenge when returned by Better Auth; TOTP is submitted to the Better Auth verification endpoint.
- The admin API status endpoint remains the authorization boundary. Hiding the admin page or using a separate hostname is not security by itself.
- The current AdminPanel is still a UI preview; activation-key creation remains disabled until server-side admin APIs and persistence exist.

## Current limitations

This milestone creates portal separation in the frontend build and a protected admin entry path. It does not create Cloudflare Pages projects, reserve hostnames, configure Worker/D1 resources, promote an admin account, or enable user signup. Those steps require the owner's Cloudflare account and a tested production email flow.
