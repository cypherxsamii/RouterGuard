# RouterGuard release and pre-release testing

RouterGuard uses a staged release process. A change must not go directly to the public stable branch without review.

## 1. Development preview
- Work on a feature branch and open a pull request to `main`.
- Cloudflare Pages creates branch/PR preview deployments for each connected Pages project when preview deployments are enabled.
- Test the user portal and admin portal using their own preview URLs. Confirm the preview build corresponds to the exact PR commit.
- Check login/signup, navigation and browser Back/Forward, responsive layout, theme toggle, and any feature changed by the PR.
- Do not use real router credentials or production network changes in preview testing.

## 2. Pre-release candidate
- After preview checks pass, publish a GitHub Release marked **Pre-release** (for example `v0.2.0-rc.1`) with test notes and known limitations.
- Share the release candidate with the project owner/testers and collect issues before stable publication.
- A pre-release is a test candidate, not the production deployment. The public Pages sites continue serving the last successful `main` deployment.

## 3. Stable release
- Fix issues found during candidate testing and repeat preview checks.
- Merge the approved PR to `main`; Cloudflare Pages deploys the production user and admin sites from their configured production branch.
- Only after production deployment succeeds, publish the matching GitHub Release without the **Pre-release** flag and provide final release notes.

## Important limitations
- The web dashboard is delivered by Cloudflare Pages; it updates on successful production deployment from `main`. Users do not install a desktop-style updater.
- The current Update Center checks published stable GitHub releases; it is not yet an in-app beta channel or a one-click rollback manager.
- Windows local-agent automatic updates are not implemented. Do not auto-update the agent until signed artifacts, signature verification, rollback and a secure installer are available.
- Cloudflare PR previews must be enabled for both Pages projects. Preview URLs are for testing and may be access-controlled by Cloudflare settings.
