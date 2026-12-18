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
- Account sign-in and the email-OTP → password-setup signup flow are implemented in the user portal.
- Public registration is controlled by the Worker `ALLOW_PUBLIC_SIGNUP` setting; PR #57 changes the intended setting to `true`. This becomes active only after the PR is merged and the Worker is deployed.
- Every public registration is assigned the server-side `user` role. The role field is not accepted from client input. Admin accounts must be provisioned separately by a trusted backend/operator procedure.
- Do not treat successful static builds as proof of OTP delivery or authenticated browser sessions; verify those end-to-end before announcing signup as live.
- Do not store router credentials, packet captures, DNS history or traffic history in D1.

## Admin portal

- The admin build uses a separate entry screen and does not expose the admin navigation item in the user workspace.
- It checks `GET /api/admin/status` with cookies before showing the admin console.
- Sign-in uses Better Auth email/password and requests a TOTP challenge when returned by Better Auth; TOTP is submitted to the Better Auth verification endpoint.
- The admin API status endpoint remains the authorization boundary. Hiding the admin page or using a separate hostname is not security by itself.
- Admin access is enforced by the Worker: the account must already have the server-side `admin` role and authenticator MFA. Public signup cannot create or promote an administrator.
- Admin account provisioning remains a controlled backend/operator task; do not add public admin registration.

## Current limitations

This milestone creates portal separation in the frontend build and a protected admin entry path. It does not create Cloudflare Pages projects, reserve hostnames, configure Worker/D1 resources, promote an admin account, or enable user signup. Those steps require the owner's Cloudflare account and a tested production email flow.


The user Settings screen now includes an account security panel. Existing accounts can sign in and optionally enroll TOTP using a manually entered Google Authenticator setup key; the key is displayed locally and is never sent to a QR-code website. Backup codes are shown during enrollment for offline storage. This panel does not enable public signup or email verification; those remain deployment gates.
