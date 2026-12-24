# RouterGuard browser preview, owner testing and stable publication

RouterGuard follows an owner-approved release gate. A feature is not published to the public production site until the owner has tested the browser preview and approved publication.

## 1. Build a test candidate
- Develop the feature on a dedicated branch and open a pull request to `main`.
- CI must pass. Both Cloudflare Pages preview deployments (user and admin) must build successfully for the exact PR commit.
- Do not merge the PR to `main` yet. Production must remain on the last approved stable build.

## 2. Owner tests the feature in a browser
- Open the Cloudflare Pages preview URL for the user portal and, where relevant, the admin portal.
- Verify the preview belongs to the exact PR commit. Treat it as a test build, not the live stable site.
- Test the new feature on desktop and mobile-sized browser windows, both dark and light themes, navigation and browser Back/Forward, and any relevant account flows.
- Use test accounts and safe test data. Never use real router credentials or make production router changes during preview testing.
- Report bugs and observations. The developer fixes them on the same branch; each new commit must pass CI and produce fresh successful preview deployments. Repeat browser testing.

## 3. Owner approval is required
- Do not merge or publish merely because CI passes or a preview deploys.
- Wait until the owner explicitly confirms that browser testing is successful and approves publication.
- If the owner finds a bug or does not approve, keep the candidate unpublished and continue fixing/testing.

## 4. Publish the stable build
- After explicit approval, merge the tested PR into `main`.
- Cloudflare Pages deploys the production user and admin sites from their configured production branch.
- Verify both production deployments succeeded before announcing the stable release.
- Publish the matching GitHub Release and release notes after production deployment is confirmed.

## Important distinctions
- A Cloudflare PR preview is the browser-test environment. It is separate from the public production deployment.
- A GitHub Release marked **Pre-release** is only release metadata/download distribution; by itself it does not create a separate hosted web app preview.
- The current Update Center checks published GitHub releases; it is not yet an in-app beta-channel switcher or rollback manager.
- The Windows local-agent auto-updater is not implemented. Do not auto-update the agent until signed artifacts, signature verification, rollback and a secure installer exist.
- Cloudflare PR previews must be enabled for both Pages projects. Preview URLs may be access-controlled by Cloudflare settings.


## Account, administrator and email live-verification gate

Automated builds and preview deployments do not prove that the deployed Worker, D1 schema, cross-origin cookies, Gmail OAuth credentials or inbox delivery work. Run this checklist against a dedicated non-production Worker/D1 database and test inbox before inviting real users. Do not point preview builds at production account data.

- [ ] `GET /health` returns HTTP 200.
- [ ] `GET /ready` returns HTTP 200 and reports database schema, authentication configuration and email configuration present. This is a configuration-presence check only; it does not validate Google OAuth credentials or prove inbox delivery.
- [ ] Confirm the deployed Worker has the intended exact user/admin Pages origins and public user signup setting.
- [ ] Register a new ordinary user; receive the six-digit OTP in the intended inbox, check HTML branding and plain-text fallback, and verify the code.
- [ ] Verify expired, incorrect and already-used OTP behavior; verify resend rotates the code and respects attempt/rate limits.
- [ ] Complete first-password setup; confirm weak/mismatched passwords are rejected and successful authentication returns to the welcome page at `/` while keeping the session active.
- [ ] Sign out; sign in again with email/password; verify invalid credentials, session persistence, refresh and sign-out behavior. Reload the welcome page and `/app`, then open a second tab; an active session must remain active until the user signs out or the server expires/revokes it.
- [ ] Enroll an authenticator, confirm it with a live TOTP code, sign out and sign in with TOTP; test a one-time recovery code and ensure it cannot be reused.
- [ ] Request password reset; receive the email, use the expiring link once, confirm password change and session revocation.
- [ ] Change profile name/photo and password; verify the corresponding notification email arrives and contains no password, OTP or recovery secret.
- [ ] Confirm `/signup` is not available on the admin portal and ordinary public signup cannot set the `admin` role.
- [ ] Promote only the verified owner account through the documented operator-only D1 procedure; sign in on the separate admin host and complete MFA before `/api/admin/status` permits access.
- [ ] Confirm a normal user and an admin without MFA receive no admin dashboard access; confirm admin sign-out and session expiry return to login.
- [ ] Verify admin account listing, disable/re-enable and activation-key actions with safe test accounts and confirm their notification emails arrive.
- [ ] Record the tested commit, Worker version, Pages URLs, test date and pass/fail outcomes. Never record passwords, OTPs, recovery codes or OAuth secrets.

A green checklist must be based on actual browser sessions and received messages, not code inspection alone. Do not deploy secrets, run remote D1 migrations or change production accounts as part of preview testing.

## Automated GitHub release channels

The repository now validates pull requests and version tags with the same release checks before creating release metadata.

- Stable tag format: `vMAJOR.MINOR.PATCH` (for example, `v1.2.0`). The workflow publishes a normal GitHub Release and marks it latest.
- Pre-release tag formats: `vMAJOR.MINOR.PATCH-alpha.N`, `-beta.N` or `-rc.N`. The workflow publishes the release as a pre-release, not as the latest stable release.
- Before publishing, the workflow runs the full Node test suite, builds both user and admin portals, runs desktop and mobile Playwright tests, applies migrations to an isolated local D1 database, and type-checks the Worker.
- The workflow creates GitHub release notes from merged PRs. It does not deploy Cloudflare Pages, deploy the Worker, apply remote D1 migrations, update router firmware or auto-update an installed client.
- Create a version tag only after the matching production deployment and owner release approval have been confirmed. A pre-release tag is release metadata; it does not create a separate hosted beta website or change the live Pages deployment.
